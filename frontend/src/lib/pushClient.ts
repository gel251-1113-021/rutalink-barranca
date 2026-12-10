'use client';

import { supabase } from './supabase';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://rutalink-backend.onrender.com';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeToWebPush(ubigeo: string): Promise<{ ok: boolean; message: string }> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { ok: false, message: 'Tu navegador no soporta Notificaciones Push.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, message: 'Debes permitir notificaciones en tu navegador.' };
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;

    let vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
    if (!vapidPublicKey) {
      const keyRes = await fetch(`${API_URL}/api/push/vapid-key`);
      if (keyRes.ok) {
        const keyJson = await keyRes.json();
        vapidPublicKey = keyJson.publicKey || '';
      }
    }

    if (!vapidPublicKey) {
      return { ok: false, message: 'Falta configurar VAPID_PUBLIC_KEY en el servidor.' };
    }

    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ||
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as unknown as BufferSource,
      }));

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;

    const saveRes = await fetch(`${API_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Province-Id': ubigeo,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        ubigeo,
      }),
    });

    if (!saveRes.ok) {
      return { ok: false, message: 'No se pudo registrar este dispositivo en el servidor.' };
    }

    return { ok: true, message: 'Notificaciones Push activadas en este dispositivo.' };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Error activando Push.' };
  }
}

export async function sendTestPush(ubigeo: string): Promise<{ ok: boolean; message: string }> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return { ok: false, message: 'Inicia sesión para enviar una prueba Push.' };

    const res = await fetch(`${API_URL}/api/push/test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Province-Id': ubigeo,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) return { ok: false, message: 'El servidor aún no tiene las llaves VAPID configuradas.' };
    return { ok: true, message: 'Notificación Push de prueba enviada.' };
  } catch {
    return { ok: false, message: 'Error de conexión al enviar prueba Push.' };
  }
}
