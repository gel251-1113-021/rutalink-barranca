import { Router, Response } from 'express';
import { z } from 'zod';
import { dbPool } from '../config/db.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { ProvinceRequest } from '../middleware/province.js';
import { io } from '../server.js';

const router = Router();

const sendMsgSchema = z.object({
  message: z.string().trim().min(1).max(600),
});

// GET /api/chat/channel/:channelKey — Historial persistente de un canal provincial o directo
router.get(
  '/channel/:channelKey',
  requireAuth,
  async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
    const channelKey = String(req.params.channelKey || '').trim().slice(0, 120);
    if (!channelKey) {
      res.status(400).json({ error: 'Canal inválido.' });
      return;
    }

    try {
      const result = await dbPool.query(
        `
        SELECT id, ubigeo_prov, channel_key, sender_id, sender_name, sender_role, message, created_at
        FROM public.provincial_chat_messages
        WHERE channel_key = $1
        ORDER BY created_at DESC
        LIMIT 60;
        `,
        [channelKey]
      );
      res.json({ channelKey, messages: result.rows.reverse() });
    } catch (err) {
      console.error('[Chat Channel GET Error]:', err);
      res.status(500).json({ error: 'No se pudo cargar el historial del canal.' });
    }
  }
);

// POST /api/chat/channel/:channelKey — Guarda mensaje en PostgreSQL y emite en tiempo real por Socket.io
router.post(
  '/channel/:channelKey',
  requireAuth,
  async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
    if (!req.user?.id) {
      res.status(401).json({ error: 'No autorizado' });
      return;
    }

    const channelKey = String(req.params.channelKey || '').trim().slice(0, 120);
    const parsed = sendMsgSchema.safeParse(req.body);
    if (!channelKey || !parsed.success) {
      res.status(400).json({ error: 'Escribe un mensaje válido.' });
      return;
    }

    const ubigeo = req.provinceUbigeo || '1502';

    try {
      const profRes = await dbPool.query(
        'SELECT full_name, active_role FROM public.profiles WHERE id = $1 LIMIT 1;',
        [req.user.id]
      );
      const senderName = profRes.rows[0]?.full_name || 'Usuario RutaLink';
      const senderRole = profRes.rows[0]?.active_role || req.user.role || 'PASAJERO';

      const inserted = await dbPool.query(
        `
        INSERT INTO public.provincial_chat_messages
          (ubigeo_prov, channel_key, sender_id, sender_name, sender_role, message)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, ubigeo_prov, channel_key, sender_id, sender_name, sender_role, message, created_at;
        `,
        [ubigeo, channelKey, req.user.id, senderName, senderRole, parsed.data.message]
      );

      const saved = inserted.rows[0];
      io.to(`group_${channelKey}`).emit('new_group_message', saved);
      res.status(201).json({ message: saved });
    } catch (err) {
      console.error('[Chat Channel POST Error]:', err);
      res.status(500).json({ error: 'No se pudo enviar el mensaje.' });
    }
  }
);

export default router;
