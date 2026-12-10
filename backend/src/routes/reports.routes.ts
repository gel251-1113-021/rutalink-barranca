import { Router, Response } from 'express';
import { z } from 'zod';
import { dbPool } from '../config/db.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { ProvinceRequest } from '../middleware/province.js';
import { io } from '../server.js';

const router = Router();

const createReportSchema = z.object({
  category: z.enum(['TRAFICO', 'ACCIDENTE', 'OBRA', 'CIERRE', 'POLICIA', 'PARADERO_LLENO']),
  description: z.string().max(240).optional(),
  lat: z.number().min(-19).max(1),
  lng: z.number().min(-82).max(-68),
});

// GET /api/reports — Lista reportes viales vigentes únicamente de la provincia activa
router.get('/', async (req: ProvinceRequest, res: Response): Promise<void> => {
  const ubigeo = req.provinceUbigeo || '1502';
  try {
    const result = await dbPool.query(
      `
      SELECT
        id,
        ubigeo_prov,
        category,
        description,
        upvotes,
        ST_Y(location::geometry) AS lat,
        ST_X(location::geometry) AS lng,
        expires_at,
        created_at
      FROM public.live_reports
      WHERE ubigeo_prov = $1 AND expires_at > NOW()
      ORDER BY created_at DESC
      LIMIT 60;
      `,
      [ubigeo]
    );
    res.json({ ubigeo, reports: result.rows });
  } catch (err) {
    console.error('[Reports GET Error]:', err);
    res.status(500).json({ error: 'Error consultando reportes viales.' });
  }
});

// POST /api/reports — Crea un reporte vial con expiración automática de 45 minutos
router.post('/', requireAuth, async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
  const parsed = createReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos de reporte inválidos.' });
    return;
  }

  const ubigeo = req.provinceUbigeo || '1502';
  const { category, description, lat, lng } = parsed.data;

  try {
    const inserted = await dbPool.query(
      `
      INSERT INTO public.live_reports (user_id, ubigeo_prov, category, description, location)
      VALUES ($1, $2, $3, $4, ST_SetSRID(ST_MakePoint($5, $6), 4326))
      RETURNING
        id,
        ubigeo_prov,
        category,
        description,
        upvotes,
        ST_Y(location::geometry) AS lat,
        ST_X(location::geometry) AS lng,
        expires_at,
        created_at;
      `,
      [req.user?.id || null, ubigeo, category, description || null, lng, lat]
    );

    const report = inserted.rows[0];
    io.to(`province_${ubigeo}`).emit('live_report_created', report);
    res.status(201).json({ report });
  } catch (err) {
    console.error('[Reports POST Error]:', err);
    res.status(500).json({ error: 'No se pudo publicar el reporte vial.' });
  }
});

export default router;
