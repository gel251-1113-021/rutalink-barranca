import webpush from 'web-push';
import { dbPool } from '../config/db.js';

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  ubigeo?: string;
}

let vapidInitialized = false;

function ensureVapidConfigured(): boolean {
  if (vapidInitialized) return true;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:soporte@rutalink.app';

  if (!publicKey || !privateKey) {
    return false;
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidInitialized = true;
  return true;
}

export class PushService {
  public static getPublicKey(): string {
    return process.env.VAPID_PUBLIC_KEY || '';
  }

  public static async saveSubscription(params: {
    userId?: string | null;
    ubigeoProv: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent?: string;
  }): Promise<void> {
    await dbPool.query(
      `
      INSERT INTO public.push_subscriptions (user_id, ubigeo_prov, endpoint, p256dh, auth, user_agent, is_active, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, TRUE, NOW())
      ON CONFLICT (endpoint)
      DO UPDATE SET
        user_id = COALESCE(EXCLUDED.user_id, public.push_subscriptions.user_id),
        ubigeo_prov = EXCLUDED.ubigeo_prov,
        p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        user_agent = EXCLUDED.user_agent,
        is_active = TRUE,
        updated_at = NOW();
      `,
      [
        params.userId || null,
        params.ubigeoProv || '1502',
        params.endpoint,
        params.p256dh,
        params.auth,
        params.userAgent || null,
      ]
    );
  }

  public static async removeSubscription(endpoint: string): Promise<void> {
    await dbPool.query(
      `UPDATE public.push_subscriptions SET is_active = FALSE, updated_at = NOW() WHERE endpoint = $1;`,
      [endpoint]
    );
  }

  private static async dispatchToRows(
    rows: Array<{ endpoint: string; p256dh: string; auth: string }>,
    payload: PushPayload
  ): Promise<{ sent: number; failed: number }> {
    if (!ensureVapidConfigured()) {
      return { sent: 0, failed: rows.length };
    }

    const body = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || '/',
      tag: payload.tag || 'rutalink-alert',
      ubigeo: payload.ubigeo,
    });

    let sent = 0;
    let failed = 0;

    await Promise.all(
      rows.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            body
          );
          sent += 1;
        } catch (err: any) {
          failed += 1;
          // Desactivar suscripciones expiradas o revocadas por el navegador
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await this.removeSubscription(sub.endpoint).catch(() => null);
          }
        }
      })
    );

    return { sent, failed };
  }

  public static async sendToUser(userId: string, payload: PushPayload) {
    const res = await dbPool.query(
      `SELECT endpoint, p256dh, auth FROM public.push_subscriptions WHERE user_id = $1 AND is_active = TRUE;`,
      [userId]
    );
    return this.dispatchToRows(res.rows, payload);
  }

  public static async sendToProvince(ubigeoProv: string, payload: PushPayload) {
    const res = await dbPool.query(
      `SELECT endpoint, p256dh, auth FROM public.push_subscriptions WHERE ubigeo_prov = $1 AND is_active = TRUE LIMIT 500;`,
      [ubigeoProv]
    );
    return this.dispatchToRows(res.rows, payload);
  }
}
