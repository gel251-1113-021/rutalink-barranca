import { Router, Response } from 'express';
import { z } from 'zod';
import { dbPool } from '../config/db.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { ProvinceRequest } from '../middleware/province.js';

const router = Router();

const ALLOWED_STOP_ROLES = new Set([
  'ADMIN_EMPRESA',
  'ADMIN_GRUPO_PASAJEROS',
  'ENCARGADO_PARADERO',
  'SUPERADMIN',
]);

const createStopSchema = z.object({
  name: z.string().min(3).max(120),
  type: z.enum(['BASE', 'ZONA_TRANQUILA', 'HABITUAL']).default('BASE'),
  address_reference: z.string().max(240).optional(),
  lat: z.number().min(-19).max(1),
  lng: z.number().min(-82).max(-68),
  group_id: z.string().uuid().optional(),
});

// GET /api/stops — Lista todos los paraderos demarcados de la provincia activa
router.get('/', async (req: ProvinceRequest, res: Response): Promise<void> => {
  const ubigeo = req.provinceUbigeo || '1502';
  try {
    const result = await dbPool.query(
      `
      SELECT
        s.id,
        s.name,
        s.type,
        s.address_reference,
        s.ubigeo_prov,
        s.group_id,
        g.name AS group_name,
        ST_Y(s.location::geometry) AS latitude,
        ST_X(s.location::geometry) AS longitude,
        COALESCE(sls.queued_vehicles_count, 0) AS queued_vehicles_count,
        sls.status_note,
        s.created_at
      FROM public.stops s
      LEFT JOIN public.groups g ON g.id = s.group_id
      LEFT JOIN public.stop_live_status sls ON sls.stop_id = s.id
      WHERE s.ubigeo_prov = $1 AND s.is_active = TRUE
      ORDER BY s.created_at DESC
      LIMIT 100;
      `,
      [ubigeo]
    );
    res.json({ ubigeo, stops: result.rows });
  } catch (err) {
    console.error('[Stops GET Error]:', err);
    res.status(500).json({ error: 'Error cargando paraderos de la provincia.' });
  }
});

// GET /api/stops/:id/details — Ficha completa de un paradero demarcado (contactos de encargado/admin + conductores afiliados)
router.get('/:id/details', async (req: ProvinceRequest, res: Response): Promise<void> => {
  const stopId = String(req.params.id || '').trim();
  if (!stopId) {
    res.status(400).json({ error: 'ID de paradero inválido.' });
    return;
  }

  try {
    const stopRes = await dbPool.query(
      `
      SELECT
        s.id, s.name, s.type, s.address_reference, s.ubigeo_prov, s.group_id,
        ST_Y(s.location::geometry) AS latitude,
        ST_X(s.location::geometry) AS longitude,
        COALESCE(sls.queued_vehicles_count, 0) AS queued_vehicles_count,
        sls.status_note,
        g.name AS group_name,
        g.type AS group_type,
        g.contact_phone AS group_phone,
        g.fare_range AS group_fare_range,
        g.description AS group_description,
        g.created_by AS group_admin_id
      FROM public.stops s
      LEFT JOIN public.groups g ON g.id = s.group_id
      LEFT JOIN public.stop_live_status sls ON sls.stop_id = s.id
      WHERE s.id = $1 AND s.is_active = TRUE
      LIMIT 1;
      `,
      [stopId]
    );

    const stop = stopRes.rows[0];
    if (!stop) {
      res.status(404).json({ error: 'Paradero no encontrado.' });
      return;
    }

    let contacts: any[] = [];
    let affiliatedDrivers: any[] = [];

    if (stop.group_id) {
      // Encargados / Administradores del grupo
      const contactsRes = await dbPool.query(
        `
        SELECT DISTINCT ON (p.id) p.id AS user_id, p.full_name, p.phone, gm.role_in_group::text AS role
        FROM public.group_members gm
        JOIN public.profiles p ON p.id = gm.user_id
        WHERE gm.group_id = $1
          AND gm.role_in_group::text IN ('ADMIN_EMPRESA', 'ENCARGADO_PARADERO', 'ADMIN_GRUPO_PASAJEROS')
        LIMIT 10;
        `,
        [stop.group_id]
      );
      contacts = contactsRes.rows;

      // Conductores afiliados con su vehículo
      const driversRes = await dbPool.query(
        `
        SELECT DISTINCT ON (p.id)
          p.id AS user_id,
          p.full_name,
          p.phone,
          v.id AS vehicle_id,
          v.plate,
          v.brand_model,
          v.status,
          v.capacity,
          v.seat_layout,
          v.status_note
        FROM public.group_members gm
        JOIN public.profiles p ON p.id = gm.user_id
        LEFT JOIN public.vehicles v ON v.owner_id = p.id
        WHERE gm.group_id = $1
          AND gm.role_in_group::text IN ('CONDUCTOR_AFILIADO', 'ADMIN_EMPRESA')
        LIMIT 25;
        `,
        [stop.group_id]
      );

      affiliatedDrivers = driversRes.rows.map((d) => {
        const seats = Array.isArray(d.seat_layout) ? d.seat_layout : [];
        const passSeats = seats.filter((s: any) => s?.type === 'passenger');
        const freeSeats = passSeats.filter((s: any) => s?.status === 'free').length;
        return {
          ...d,
          freeSeats: passSeats.length > 0 ? freeSeats : d.capacity ?? 0,
          totalSeats: passSeats.length > 0 ? passSeats.length : d.capacity ?? 0,
        };
      });
    }

    res.json({ stop, contacts, affiliatedDrivers });
  } catch (err) {
    console.error('[Stop Details GET Error]:', err);
    res.status(500).json({ error: 'Error consultando información del paradero.' });
  }
});

// POST /api/stops — Demarcar un paradero exacto en la provincia activa (Solo Admin/Despachador)
router.post('/', requireAuth, async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado.' });
    return;
  }

  // Verificar rol real en public.profiles (nunca confiar solo en el cliente)
  const profRes = await dbPool.query('SELECT active_role FROM public.profiles WHERE id = $1 LIMIT 1;', [
    req.user.id,
  ]);
  const realRole = profRes.rows[0]?.active_role || req.user.role || 'PASAJERO';

  if (!ALLOWED_STOP_ROLES.has(realRole)) {
    res.status(403).json({
      error: 'Solo administradores de empresa/grupo o despachadores pueden demarcar paraderos oficiales.',
    });
    return;
  }

  const parsed = createStopSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos del paradero inválidos.' });
    return;
  }

  const ubigeo = req.provinceUbigeo || '1502';
  const { name, type, address_reference, lat, lng, group_id } = parsed.data;

  try {
    // Si no envió group_id, asociar automáticamente al grupo/empresa que administra o despacha el usuario
    let resolvedGroupId = group_id || null;
    if (!resolvedGroupId) {
      const grpRes = await dbPool.query(
        `
        SELECT g.id FROM public.groups g
        LEFT JOIN public.group_members gm ON gm.group_id = g.id AND gm.user_id = $1
        WHERE g.created_by = $1 OR gm.role_in_group IN ('ADMIN_EMPRESA', 'ENCARGADO_PARADERO')
        ORDER BY g.created_at DESC
        LIMIT 1;
        `,
        [req.user.id]
      );
      resolvedGroupId = grpRes.rows[0]?.id || null;
    }

    const inserted = await dbPool.query(
      `
      INSERT INTO public.stops (group_id, name, type, location, address_reference, ubigeo_prov, is_active)
      VALUES ($1, $2, $3::stop_type, ST_SetSRID(ST_MakePoint($4, $5), 4326), $6, $7, TRUE)
      RETURNING
        id,
        group_id,
        name,
        type,
        address_reference,
        ubigeo_prov,
        ST_Y(location::geometry) AS latitude,
        ST_X(location::geometry) AS longitude,
        created_at;
      `,
      [resolvedGroupId, name.trim(), type, lng, lat, address_reference?.trim() || null, ubigeo]
    );

    res.status(201).json({ stop: inserted.rows[0] });
  } catch (err) {
    console.error('[Stops POST Error]:', err);
    res.status(500).json({ error: 'No se pudo demarcar el paradero.' });
  }
});

// DELETE /api/stops/:id — Dar de baja un paradero demarcado (Solo Admin/Despachador)
router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado.' });
    return;
  }

  const profRes = await dbPool.query('SELECT active_role FROM public.profiles WHERE id = $1 LIMIT 1;', [
    req.user.id,
  ]);
  const realRole = profRes.rows[0]?.active_role || 'PASAJERO';
  if (!ALLOWED_STOP_ROLES.has(realRole)) {
    res.status(403).json({ error: 'No tienes permisos para eliminar paraderos.' });
    return;
  }

  try {
    await dbPool.query('UPDATE public.stops SET is_active = FALSE WHERE id = $1;', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    console.error('[Stops DELETE Error]:', err);
    res.status(500).json({ error: 'No se pudo eliminar el paradero.' });
  }
});

export default router;
