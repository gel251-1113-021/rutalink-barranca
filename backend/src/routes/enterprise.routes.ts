import { Router, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { dbPool } from '../config/db.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { ProvinceRequest } from '../middleware/province.js';
import { EmailService } from '../services/email.service.js';

const router = Router();

function isWithinPeruShift(shiftStart: string, shiftEnd: string, daysOfWeek: number[]): boolean {
  const nowPeru = new Date(
    new Date().toLocaleString('en-US', { timeZone: 'America/Lima' })
  );
  const isoDay = nowPeru.getDay() === 0 ? 7 : nowPeru.getDay();
  if (Array.isArray(daysOfWeek) && daysOfWeek.length > 0 && !daysOfWeek.includes(isoDay)) {
    return false;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const currentTime = `${pad(nowPeru.getHours())}:${pad(nowPeru.getMinutes())}:00`;
  return currentTime >= shiftStart && currentTime <= shiftEnd;
}

// GET /api/enterprise/my-group — Devuelve la empresa/comité del Administrador, invitaciones y despachadores TBAC
router.get('/my-group', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  try {
    const grpRes = await dbPool.query(
      `
      SELECT g.*
      FROM public.groups g
      LEFT JOIN public.group_members gm ON gm.group_id = g.id AND gm.user_id = $1
      WHERE g.created_by = $1 OR gm.role_in_group = 'ADMIN_EMPRESA'
      ORDER BY g.created_at DESC
      LIMIT 1;
      `,
      [req.user.id]
    );
    const group = grpRes.rows[0] || null;
    if (!group) {
      res.json({ group: null, invitations: [], dispatchers: [] });
      return;
    }

    const [invRes, dispRes] = await Promise.all([
      dbPool.query(
        `SELECT * FROM public.group_invitations WHERE group_id = $1 AND is_active = TRUE ORDER BY created_at DESC LIMIT 20;`,
        [group.id]
      ),
      dbPool.query(
        `SELECT * FROM public.dispatcher_credentials WHERE group_id = $1 AND is_active = TRUE ORDER BY created_at DESC LIMIT 20;`,
        [group.id]
      ),
    ]);

    res.json({
      group,
      invitations: invRes.rows,
      dispatchers: dispRes.rows,
    });
  } catch (err) {
    console.error('[Enterprise MyGroup Error]:', err);
    res.status(500).json({ error: 'Error consultando información de empresa.' });
  }
});

// POST /api/enterprise/invitations — Genera código seguro para afiliar un conductor a la empresa
router.post('/invitations', requireAuth, async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const schema = z.object({
    groupId: z.string().uuid(),
    maxUses: z.number().int().min(1).max(50).default(5),
    daysValid: z.number().int().min(1).max(30).default(7),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Parámetros de invitación inválidos.' });
    return;
  }

  try {
    const code = `RL-${req.provinceUbigeo || '1502'}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const inserted = await dbPool.query(
      `
      INSERT INTO public.group_invitations (group_id, created_by, code, target_role, max_uses, expires_at)
      VALUES ($1, $2, $3, 'CONDUCTOR_AFILIADO', $4, NOW() + ($5 || ' days')::interval)
      RETURNING *;
      `,
      [parsed.data.groupId, req.user.id, code, parsed.data.maxUses, parsed.data.daysValid]
    );
    res.status(201).json({ invitation: inserted.rows[0] });
  } catch (err) {
    console.error('[Enterprise Create Invitation Error]:', err);
    res.status(500).json({ error: 'No se pudo generar el código de invitación.' });
  }
});

// POST /api/enterprise/dispatchers — Solo un Administrador crea credenciales TBAC para Encargado de Paradero
router.post('/dispatchers', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const schema = z.object({
    groupId: z.string().uuid(),
    assignedEmail: z.string().email(),
    shiftStart: z.string().regex(/^\d{2}:\d{2}$/),
    shiftEnd: z.string().regex(/^\d{2}:\d{2}$/),
    daysOfWeek: z.array(z.number().int().min(1).max(7)).min(1).default([1, 2, 3, 4, 5, 6]),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Verifica el correo y el horario del turno (HH:MM).' });
    return;
  }

  const cleanEmail = parsed.data.assignedEmail.trim().toLowerCase();
  const inviteCode = `DESP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  try {
    const existingUser = await dbPool.query(
      'SELECT id FROM public.profiles WHERE lower(email) = $1 LIMIT 1;',
      [cleanEmail]
    );
    const assignedUserId = existingUser.rows[0]?.id || null;

    const inserted = await dbPool.query(
      `
      INSERT INTO public.dispatcher_credentials
        (group_id, created_by, assigned_email, assigned_user_id, shift_start, shift_end, days_of_week, invite_code)
      VALUES ($1, $2, $3, $4, $5::time, $6::time, $7::int[], $8)
      RETURNING *;
      `,
      [
        parsed.data.groupId,
        req.user.id,
        cleanEmail,
        assignedUserId,
        `${parsed.data.shiftStart}:00`,
        `${parsed.data.shiftEnd}:00`,
        parsed.data.daysOfWeek,
        inviteCode,
      ]
    );

    // Notificar por correo oficial desde no-reply@rutalink.app
    EmailService.sendEmail({
      to: cleanEmail,
      subject: '[RutaLink] Credencial de Encargado de Paradero asignada',
      html: `
        <div style="font-family: -apple-system, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #E2E5E8; border-radius: 16px;">
          <h2 style="color: #0D7A5F; margin-top: 0;">Credencial de Encargado de Paradero</h2>
          <p style="font-size: 15px; color: #334155;">Un administrador te ha asignado un turno operativo de Despachador en <strong>RutaLink Perú</strong>.</p>
          <div style="background: #F7F7F5; padding: 14px; border-radius: 12px; margin: 16px 0;">
            <p style="margin: 4px 0;"><strong>Horario autorizado (Hora Perú):</strong> ${parsed.data.shiftStart} a ${parsed.data.shiftEnd}</p>
            <p style="margin: 4px 0;"><strong>Código de credencial:</strong> <code>${inviteCode}</code></p>
          </div>
          <p style="font-size: 13px; color: #536471;">Inicia sesión (o regístrate como Pasajero) con este mismo correo. Durante tu turno podrás activar el modo Despachador desde tu perfil; fuera de turno operarás normalmente como Pasajero.</p>
        </div>
      `,
    }).catch(() => null);

    res.status(201).json({ dispatcher: inserted.rows[0] });
  } catch (err) {
    console.error('[Enterprise Create Dispatcher Error]:', err);
    res.status(500).json({ error: 'No se pudo crear la credencial de despachador.' });
  }
});

// GET /api/enterprise/tbac-status — Verifica si el usuario actual tiene turno TBAC activo ahora
router.get('/tbac-status', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id || !req.user?.email) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  try {
    const credRes = await dbPool.query(
      `
      SELECT dc.*, g.name AS group_name
      FROM public.dispatcher_credentials dc
      LEFT JOIN public.groups g ON g.id = dc.group_id
      WHERE (dc.assigned_user_id = $1 OR lower(dc.assigned_email) = lower($2))
        AND dc.is_active = TRUE
      LIMIT 1;
      `,
      [req.user.id, req.user.email]
    );
    const cred = credRes.rows[0];
    if (!cred) {
      res.json({ hasCredential: false, inShiftNow: false });
      return;
    }

    const inShiftNow = isWithinPeruShift(cred.shift_start, cred.shift_end, cred.days_of_week);
    res.json({
      hasCredential: true,
      inShiftNow,
      groupName: cred.group_name,
      shiftStart: cred.shift_start.slice(0, 5),
      shiftEnd: cred.shift_end.slice(0, 5),
      daysOfWeek: cred.days_of_week,
    });
  } catch (err) {
    console.error('[TBAC Status Error]:', err);
    res.status(500).json({ error: 'Error consultando estado de turno.' });
  }
});

// GET /api/enterprise/provincial-groups — Lista grupos comunitarios y empresas/comités de la provincia activa
router.get('/provincial-groups', async (req: ProvinceRequest, res: Response): Promise<void> => {
  const ubigeo = req.provinceUbigeo || '1502';
  let currentUserId: string | null = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const { supabase } = await import('../config/supabase.js');
      const { data } = await supabase.auth.getUser(authHeader.slice(7));
      currentUserId = data?.user?.id || null;
    } catch {
      currentUserId = null;
    }
  }

  try {
    const result = await dbPool.query(
      `
      SELECT
        g.id, g.name, g.type, g.description, g.contact_phone, g.fare_range, g.ubigeo_prov, g.created_by, g.created_at,
        (SELECT COUNT(*)::int FROM public.group_members gm WHERE gm.group_id = g.id) AS members_count,
        (SELECT COUNT(*)::int FROM public.stops s WHERE s.group_id = g.id AND s.is_active = TRUE) AS stops_count,
        CASE WHEN $2::uuid IS NOT NULL THEN EXISTS (
          SELECT 1 FROM public.group_members gm2 WHERE gm2.group_id = g.id AND gm2.user_id = $2::uuid
        ) ELSE FALSE END AS is_member,
        CASE WHEN $2::uuid IS NOT NULL THEN (g.created_by = $2::uuid) ELSE FALSE END AS is_creator
      FROM public.groups g
      WHERE g.ubigeo_prov = $1 AND g.is_active = TRUE
      ORDER BY is_member DESC, g.type ASC, g.created_at DESC
      LIMIT 60;
      `,
      [ubigeo, currentUserId]
    );
    res.json({ ubigeo, groups: result.rows });
  } catch (err) {
    console.error('[Provincial Groups GET Error]:', err);
    res.status(500).json({ error: 'Error cargando grupos de la provincia.' });
  }
});

// GET /api/enterprise/groups/:id/members — Lista miembros de un grupo
router.get('/groups/:id/members', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const groupId = String(req.params.id || '').trim();
  try {
    const result = await dbPool.query(
      `
      SELECT gm.user_id, gm.role_in_group, gm.created_at AS joined_at, p.full_name, p.phone
      FROM public.group_members gm
      JOIN public.profiles p ON p.id = gm.user_id
      WHERE gm.group_id = $1
      ORDER BY gm.created_at ASC
      LIMIT 100;
      `,
      [groupId]
    );
    res.json({ members: result.rows });
  } catch (err) {
    console.error('[Group Members Error]:', err);
    res.status(500).json({ error: 'No se pudieron cargar los miembros del grupo.' });
  }
});

// DELETE /api/enterprise/groups/:id/leave — Salir de un grupo
router.delete('/groups/:id/leave', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }
  const groupId = String(req.params.id || '').trim();
  try {
    await dbPool.query('DELETE FROM public.group_members WHERE group_id = $1 AND user_id = $2;', [groupId, req.user.id]);
    res.json({ success: true });
  } catch (err) {
    console.error('[Leave Group Error]:', err);
    res.status(500).json({ error: 'No se pudo salir del grupo.' });
  }
});

// DELETE /api/enterprise/groups/:id — Eliminar grupo comunitario (solo creador)
router.delete('/groups/:id', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }
  const groupId = String(req.params.id || '').trim();
  try {
    const chk = await dbPool.query('SELECT created_by FROM public.groups WHERE id = $1 LIMIT 1;', [groupId]);
    if (chk.rows.length === 0) {
      res.status(404).json({ error: 'Grupo no encontrado.' });
      return;
    }
    if (chk.rows[0].created_by !== req.user.id) {
      res.status(403).json({ error: 'Solo el creador puede eliminar este grupo.' });
      return;
    }
    await dbPool.query('DELETE FROM public.group_members WHERE group_id = $1;', [groupId]).catch(() => null);
    await dbPool.query('DELETE FROM public.group_invitations WHERE group_id = $1;', [groupId]).catch(() => null);
    await dbPool.query('DELETE FROM public.groups WHERE id = $1;', [groupId]);
    res.json({ success: true });
  } catch (err) {
    console.error('[Delete Group Error]:', err);
    res.status(500).json({ error: 'No se pudo eliminar el grupo.' });
  }
});

// POST /api/enterprise/community-groups — Cualquier usuario autenticado puede crear un Grupo Comunitario de Pasajeros
router.post('/community-groups', requireAuth, async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const schema = z.object({
    name: z.string().trim().min(3).max(120),
    description: z.string().trim().max(260).optional(),
    fareRange: z.string().trim().max(60).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Ingresa un nombre válido (mín. 3 caracteres) para tu grupo comunitario.' });
    return;
  }

  const ubigeo = req.provinceUbigeo || '1502';
  try {
    const grpRes = await dbPool.query(
      `
      INSERT INTO public.groups (name, type, description, fare_range, ubigeo_prov, created_by, is_active)
      VALUES ($1, 'COMUNITARIO', $2, $3, $4, $5, TRUE)
      RETURNING *;
      `,
      [parsed.data.name, parsed.data.description || null, parsed.data.fareRange || null, ubigeo, req.user.id]
    );
    const group = grpRes.rows[0];
    if (group?.id) {
      await dbPool.query(
        `
        INSERT INTO public.group_members (group_id, user_id, role_in_group, status)
        VALUES ($1, $2, 'PASAJERO'::user_role, 'ACTIVO')
        ON CONFLICT (group_id, user_id) DO NOTHING;
        `,
        [group.id, req.user.id]
      );
    }
    res.status(201).json({ group });
  } catch (err) {
    console.error('[Create Community Group Error]:', err);
    res.status(500).json({ error: 'No se pudo crear el grupo comunitario.' });
  }
});

// POST /api/enterprise/groups/:id/join — Unirse a un grupo comunitario o seguir una empresa como pasajero
router.post('/groups/:id/join', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }
  const groupId = String(req.params.id || '').trim();
  try {
    await dbPool.query(
      `
      INSERT INTO public.group_members (group_id, user_id, role_in_group, status)
      VALUES ($1, $2, 'PASAJERO'::user_role, 'ACTIVO')
      ON CONFLICT (group_id, user_id) DO NOTHING;
      `,
      [groupId, req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error('[Join Group Error]:', err);
    res.status(500).json({ error: 'No se pudo unir al grupo.' });
  }
});

export default router;
