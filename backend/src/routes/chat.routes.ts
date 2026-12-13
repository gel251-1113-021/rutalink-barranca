import { Router, Response } from 'express';
import { z } from 'zod';
import { dbPool } from '../config/db.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { ProvinceRequest } from '../middleware/province.js';
import { io } from '../server.js';
import { PushService } from '../services/push.service.js';

const router = Router();

const sendMsgSchema = z.object({
  message: z.string().trim().min(1).max(600),
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractDmRecipient(channelKey: string, senderId: string): string | null {
  if (!channelKey.startsWith('dm_')) return null;
  const parts = channelKey.slice(3).split('_');
  if (parts.length !== 2) return null;
  const [a, b] = parts;
  if (!UUID_REGEX.test(a) || !UUID_REGEX.test(b)) return null;
  if (a === senderId) return b;
  if (b === senderId) return a;
  return null;
}

// GET /api/chat/inbox — Bandeja de entrada de conversaciones directas 1 a 1 del usuario
router.get('/inbox', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  try {
    const uid = req.user.id;
    const rows = await dbPool.query(
      `
      SELECT DISTINCT ON (channel_key)
        channel_key,
        sender_id,
        sender_name,
        message AS last_message,
        created_at AS last_at
      FROM public.provincial_chat_messages
      WHERE channel_key LIKE 'dm_%'
        AND position($1 in channel_key) > 0
      ORDER BY channel_key, created_at DESC
      LIMIT 30;
      `,
      [uid]
    );

    const otherIds = rows.rows
      .map((r) => extractDmRecipient(r.channel_key, uid))
      .filter((id): id is string => Boolean(id));

    let profileMap = new Map<string, { full_name: string; active_role: string }>();
    if (otherIds.length > 0) {
      const profRes = await dbPool.query(
        'SELECT id, full_name, active_role FROM public.profiles WHERE id = ANY($1::uuid[]);',
        [otherIds]
      );
      for (const p of profRes.rows) {
        profileMap.set(p.id, { full_name: p.full_name, active_role: p.active_role });
      }
    }

    const conversations = rows.rows
      .map((r) => {
        const peerId = extractDmRecipient(r.channel_key, uid);
        const peer = peerId ? profileMap.get(peerId) : undefined;
        return {
          channelKey: r.channel_key,
          peerId,
          peerName: peer?.full_name || r.sender_name || 'Usuario RutaLink',
          peerRole: peer?.active_role || 'PASAJERO',
          lastMessage: r.last_message,
          lastAt: r.last_at,
        };
      })
      .sort((a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime());

    res.json({ conversations });
  } catch (err) {
    console.error('[Chat Inbox GET Error]:', err);
    res.status(500).json({ error: 'No se pudo cargar tu bandeja de mensajes.' });
  }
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

    // Seguridad en DM: solo los 2 participantes pueden leer su conversación privada
    if (channelKey.startsWith('dm_') && req.user?.id && !channelKey.includes(req.user.id)) {
      res.status(403).json({ error: 'No tienes acceso a esta conversación privada.' });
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

// POST /api/chat/channel/:channelKey — Guarda mensaje, emite por Socket.io y envía Web Push real al destinatario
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

    if (channelKey.startsWith('dm_') && !channelKey.includes(req.user.id)) {
      res.status(403).json({ error: 'No puedes escribir en una conversación privada ajena.' });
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

      // 1. Emitir a quienes tienen la sala abierta
      io.to(`group_${channelKey}`).emit('new_group_message', saved);

      // 2. Si es mensaje privado 1 a 1, notificar a la sala privada del destinatario + enviar Web Push real al dispositivo
      const recipientId = extractDmRecipient(channelKey, req.user.id);
      if (recipientId) {
        io.to(`user_${recipientId}`).emit('direct_message_received', saved);
        PushService.sendToUser(recipientId, {
          title: `Mensaje de ${senderName}`,
          body: parsed.data.message.slice(0, 120),
          url: `/?open=chat&peerId=${encodeURIComponent(req.user.id)}&peerName=${encodeURIComponent(senderName)}`,
          tag: `dm-${channelKey}`,
          ubigeo,
        }).catch(() => null);
      } else {
        // Canal público provincial: alerta ligera a la provincia
        io.to(`province_${ubigeo}`).emit('channel_message_alert', saved);
      }

      res.status(201).json({ message: saved });
    } catch (err) {
      console.error('[Chat Channel POST Error]:', err);
      res.status(500).json({ error: 'No se pudo enviar el mensaje.' });
    }
  }
);

export default router;
