import { Router, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { dbPool } from '../config/db.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { ProvinceRequest } from '../middleware/province.js';
import { io } from '../server.js';
import { PushService } from '../services/push.service.js';

const router = Router();

const createRideSchema = z.object({
  request_type: z.enum(['ASIENTO', 'CARRERA_EXPRESO']).default('ASIENTO'),
  seats_requested: z.number().int().min(1).max(10).default(1),
  origin: z.string().trim().min(2).max(160),
  destination: z.string().trim().min(2).max(160),
  proposed_fare: z.number().min(0.5).max(500),
  has_pets: z.boolean().default(false),
  has_cargo: z.boolean().default(false),
  notes: z.string().trim().max(240).optional(),
  driver_id: z.string().uuid().optional().nullable(),
  vehicle_id: z.string().uuid().optional().nullable(),
});

const respondRideSchema = z.object({
  status: z.enum(['ACEPTADO', 'CONTRAOFERTA', 'RECHAZADO']),
  driver_fare: z.number().min(0.5).max(500).optional(),
  driver_reply: z.string().trim().max(240).optional(),
});

const updateFaresSchema = z.object({
  vehicleId: z.string().uuid(),
  base_fare: z.number().min(0.5).max(200),
  express_fare: z.number().min(1).max(500),
  allows_pets: z.boolean(),
  allows_cargo: z.boolean(),
  fare_notes: z.string().max(180).optional(),
});

// GET /api/rides/my — Bandeja real de solicitudes (como Pasajero y como Conductor en la provincia activa)
router.get('/my', requireAuth, async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }
  const ubigeo = req.provinceUbigeo || '1502';

  try {
    const [asPassengerRes, asDriverRes] = await Promise.all([
      dbPool.query(
        `
        SELECT rr.*, p.full_name AS driver_name, p.phone AS driver_phone, v.plate AS vehicle_plate, v.brand_model
        FROM public.ride_requests rr
        LEFT JOIN public.profiles p ON p.id = rr.driver_id
        LEFT JOIN public.vehicles v ON v.id = rr.vehicle_id
        WHERE rr.passenger_id = $1
        ORDER BY rr.created_at DESC
        LIMIT 25;
        `,
        [req.user.id]
      ),
      dbPool.query(
        `
        SELECT rr.*, p.phone AS passenger_phone
        FROM public.ride_requests rr
        LEFT JOIN public.profiles p ON p.id = rr.passenger_id
        WHERE rr.passenger_id <> $1
          AND (
            rr.driver_id = $1
            OR (rr.driver_id IS NULL AND rr.ubigeo_prov = $2 AND rr.status = 'PENDIENTE')
          )
        ORDER BY rr.created_at DESC
        LIMIT 25;
        `,
        [req.user.id, ubigeo]
      ),
    ]);

    res.json({
      asPassenger: asPassengerRes.rows,
      asDriver: asDriverRes.rows,
    });
  } catch (err) {
    console.error('[Rides GET /my Error]:', err);
    res.status(500).json({ error: 'No se pudo cargar la bandeja de solicitudes.' });
  }
});

// POST /api/rides/request — Pasajero solicita carrera o reserva asiento rápido (Socket + Web Push directo al conductor)
router.post('/request', requireAuth, async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const parsed = createRideSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Completa origen, destino y tarifa propuesta válida.' });
    return;
  }

  const d = parsed.data;
  if (d.driver_id && d.driver_id === req.user.id) {
    res.status(400).json({ error: 'No puedes enviarte una solicitud de viaje a ti mismo.' });
    return;
  }

  const ubigeo = req.provinceUbigeo || '1502';
  const pin = String(crypto.randomInt(1000, 9999));

  try {
    const profRes = await dbPool.query(
      'SELECT full_name FROM public.profiles WHERE id = $1 LIMIT 1;',
      [req.user.id]
    );
    const passengerName = profRes.rows[0]?.full_name || 'Pasajero RutaLink';

    const inserted = await dbPool.query(
      `
      INSERT INTO public.ride_requests (
        ubigeo_prov, passenger_id, passenger_name, driver_id, vehicle_id,
        request_type, seats_requested, origin, destination, proposed_fare,
        has_pets, has_cargo, notes, status, security_pin
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'PENDIENTE', $14)
      RETURNING *;
      `,
      [
        ubigeo,
        req.user.id,
        passengerName,
        d.driver_id || null,
        d.vehicle_id || null,
        d.request_type,
        d.seats_requested,
        d.origin,
        d.destination,
        d.proposed_fare,
        d.has_pets,
        d.has_cargo,
        d.notes || null,
        pin,
      ]
    );

    const ride = inserted.rows[0];
    const extras = [d.has_pets ? 'Mascota' : '', d.has_cargo ? 'Cajas/Equipaje' : '']
      .filter(Boolean)
      .join(' · ');
    const pushTitle =
      d.request_type === 'ASIENTO'
        ? `Reserva de ${d.seats_requested} asiento(s) · ${passengerName}`
        : `Solicitud de carrera · ${passengerName}`;
    const pushBody = `${d.origin} → ${d.destination} · S/ ${d.proposed_fare.toFixed(2)}${
      extras ? ` (${extras})` : ''
    }`;

    if (d.driver_id) {
      io.to(`user_${d.driver_id}`).emit('ride_request_incoming', ride);
      PushService.sendToUser(d.driver_id, {
        title: pushTitle,
        body: pushBody,
        url: '/?open=rides',
        tag: `ride-${ride.id}`,
        ubigeo,
      }).catch(() => null);
    } else {
      io.to(`province_${ubigeo}`).emit('ride_request_incoming', ride);
    }

    res.status(201).json({ ride });
  } catch (err) {
    console.error('[Rides POST /request Error]:', err);
    res.status(500).json({ error: 'No se pudo enviar la solicitud.' });
  }
});

// PATCH /api/rides/:id/respond — Conductor acepta, contraoferta o responde rápido (Socket + Web Push al pasajero)
router.patch('/:id/respond', requireAuth, async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const parsed = respondRideSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Respuesta inválida.' });
    return;
  }

  const rideId = String(req.params.id || '').trim();
  const { status, driver_fare, driver_reply } = parsed.data;

  try {
    const existingRes = await dbPool.query('SELECT * FROM public.ride_requests WHERE id = $1 LIMIT 1;', [rideId]);
    const existing = existingRes.rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Solicitud no encontrada.' });
      return;
    }
    if (existing.passenger_id === req.user.id) {
      res.status(400).json({ error: 'No puedes responder tu propia solicitud.' });
      return;
    }

    const driverInfoRes = await dbPool.query(
      `
      SELECT p.full_name, v.id AS vehicle_id, v.plate, v.brand_model
      FROM public.profiles p
      LEFT JOIN public.vehicles v ON v.owner_id = p.id
      WHERE p.id = $1
      LIMIT 1;
      `,
      [req.user.id]
    );
    const drv = driverInfoRes.rows[0];

    const updatedRes = await dbPool.query(
      `
      UPDATE public.ride_requests
      SET status = $1,
          driver_id = COALESCE(driver_id, $2),
          vehicle_id = COALESCE(vehicle_id, $3),
          driver_fare = COALESCE($4, driver_fare, proposed_fare),
          driver_reply = COALESCE($5, driver_reply),
          updated_at = NOW()
      WHERE id = $6
      RETURNING *;
      `,
      [status, req.user.id, drv?.vehicle_id || null, driver_fare ?? null, driver_reply ?? null, rideId]
    );

    const updated = {
      ...updatedRes.rows[0],
      driver_name: drv?.full_name || 'Conductor',
      vehicle_plate: drv?.plate || '',
      brand_model: drv?.brand_model || '',
    };

    io.to(`user_${existing.passenger_id}`).emit('ride_response_received', updated);

    const title =
      status === 'ACEPTADO'
        ? `¡Viaje aceptado por ${updated.driver_name}!`
        : status === 'CONTRAOFERTA'
        ? `Contraoferta de ${updated.driver_name}: S/ ${Number(updated.driver_fare).toFixed(2)}`
        : `Solicitud rechazada por ${updated.driver_name}`;

    const body =
      driver_reply ||
      (status === 'ACEPTADO'
        ? `PIN de abordaje: ${updated.security_pin} · Placa ${updated.vehicle_plate || 'confirmada'}`
        : `Revisa tu bandeja de viajes en RutaLink.`);

    PushService.sendToUser(existing.passenger_id, {
      title,
      body,
      url: '/?open=rides',
      tag: `ride-resp-${rideId}`,
      ubigeo: existing.ubigeo_prov,
    }).catch(() => null);

    res.json({ ride: updated });
  } catch (err) {
    console.error('[Rides PATCH /respond Error]:', err);
    res.status(500).json({ error: 'No se pudo enviar tu respuesta.' });
  }
});

// PATCH /api/rides/:id/cancel — Pasajero cancela su solicitud
router.patch('/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  try {
    const resUpd = await dbPool.query(
      `
      UPDATE public.ride_requests
      SET status = 'CANCELADO', updated_at = NOW()
      WHERE id = $1 AND passenger_id = $2
      RETURNING *;
      `,
      [req.params.id, req.user.id]
    );
    if (resUpd.rowCount === 0) {
      res.status(404).json({ error: 'Solicitud no encontrada.' });
      return;
    }
    res.json({ ride: resUpd.rows[0] });
  } catch (err) {
    console.error('[Rides Cancel Error]:', err);
    res.status(500).json({ error: 'No se pudo cancelar la solicitud.' });
  }
});

// PUT /api/rides/vehicle-fares — Conductor configura sus tarifas base, expreso y condiciones (mascotas/cajas)
router.put('/vehicle-fares', requireAuth, async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const parsed = updateFaresSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Tarifas inválidas.' });
    return;
  }

  const d = parsed.data;
  const ubigeo = req.provinceUbigeo || '1502';

  try {
    const updated = await dbPool.query(
      `
      UPDATE public.vehicles
      SET base_fare = $1,
          express_fare = $2,
          allows_pets = $3,
          allows_cargo = $4,
          fare_notes = $5,
          updated_at = NOW()
      WHERE id = $6 AND owner_id = $7
      RETURNING *;
      `,
      [d.base_fare, d.express_fare, d.allows_pets, d.allows_cargo, d.fare_notes || '', d.vehicleId, req.user.id]
    );

    if (updated.rowCount === 0) {
      res.status(403).json({ error: 'No se encontró tu vehículo para actualizar tarifas.' });
      return;
    }

    io.to(`province_${ubigeo}`).emit('vehicle_fares_updated', {
      vehicleId: d.vehicleId,
      base_fare: d.base_fare,
      express_fare: d.express_fare,
      allows_pets: d.allows_pets,
      allows_cargo: d.allows_cargo,
      fare_notes: d.fare_notes || '',
    });

    res.json({ vehicle: updated.rows[0] });
  } catch (err) {
    console.error('[Vehicle Fares Update Error]:', err);
    res.status(500).json({ error: 'No se pudieron guardar tus tarifas.' });
  }
});

export default router;
