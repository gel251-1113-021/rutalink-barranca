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
    const inserted = await dbPool.query(
      `
      INSERT INTO public.stops (group_id, name, type, location, address_reference, ubigeo_prov, is_active)
      VALUES ($1, $2, $3::stop_type, ST_SetSRID(ST_MakePoint($4, $5), 4326), $6, $7, TRUE)
      RETURNING
        id,
        name,
        type,
        address_reference,
        ubigeo_prov,
        ST_Y(location::geometry) AS latitude,
        ST_X(location::geometry) AS longitude,
        created_at;
      `,
      [group_id || null, name.trim(), type, lng, lat, address_reference?.trim() || null, ubigeo]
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
