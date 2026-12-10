import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { PushService } from '../services/push.service.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { ProvinceRequest } from '../middleware/province.js';
import { supabase } from '../config/supabase.js';

const router = Router();

const subscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(10),
      auth: z.string().min(5),
    }),
  }),
  ubigeo: z.string().regex(/^\d{4}$/).optional(),
});

// GET /api/push/vapid-key — Devuelve la llave pública VAPID para suscribir navegadores
router.get('/vapid-key', (_req: Request, res: Response) => {
  const publicKey = PushService.getPublicKey();
  res.json({
    configured: Boolean(publicKey),
    publicKey,
  });
});

// POST /api/push/subscribe — Guarda suscripción Push (con usuario si está logueado y provincia activa)
router.post('/subscribe', async (req: ProvinceRequest, res: Response): Promise<void> => {
  const parsed = subscribeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Suscripción Push inválida.' });
    return;
  }

  let userId: string | null = null;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    const { data } = await supabase.auth.getUser(token).catch(() => ({ data: { user: null } }));
    userId = data?.user?.id || null;
  }

  try {
    await PushService.saveSubscription({
      userId,
      ubigeoProv: parsed.data.ubigeo || req.provinceUbigeo || '1502',
      endpoint: parsed.data.subscription.endpoint,
      p256dh: parsed.data.subscription.keys.p256dh,
      auth: parsed.data.subscription.keys.auth,
      userAgent: req.headers['user-agent'],
    });

    res.status(201).json({ success: true });
  } catch (err) {
    console.error('[Push Subscribe Error]:', err);
    res.status(500).json({ error: 'No se pudo registrar la suscripción Push.' });
  }
});

// POST /api/push/unsubscribe — Desactiva una suscripción Push
router.post('/unsubscribe', async (req: Request, res: Response): Promise<void> => {
  const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
  if (!endpoint) {
    res.status(400).json({ error: 'Falta el endpoint de suscripción.' });
    return;
  }
  await PushService.removeSubscription(endpoint).catch(() => null);
  res.json({ success: true });
});

// POST /api/push/test — Envía una notificación Push de prueba al usuario autenticado
router.post('/test', requireAuth, async (req: AuthenticatedRequest & ProvinceRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  try {
    const result = await PushService.sendToUser(req.user.id, {
      title: 'RutaLink Perú · Notificaciones activas',
      body: `Recibirás alertas en tiempo real para tu provincia activa (UBIGEO ${req.provinceUbigeo || '1502'}).`,
      url: '/',
      tag: 'rutalink-test',
      ubigeo: req.provinceUbigeo,
    });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[Push Test Error]:', err);
    res.status(500).json({ error: 'Error enviando notificación de prueba.' });
  }
});

export default router;
