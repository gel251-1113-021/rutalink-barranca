'use client';

/**
 * Motor ligero de sonido y vibración para notificaciones en tiempo real (Web Audio API).
 * Cero archivos externos, funciona 100% offline y respeta el silencio del usuario.
 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => null);
  }
  return audioCtx;
}

export function isSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem('rutalink_sound_muted') === '1';
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('rutalink_sound_muted', muted ? '1' : '0');
}

export function playNotificationSound(kind: 'message' | 'alert' | 'success' = 'message'): void {
  if (isSoundMuted()) return;

  // Vibración nativa en dispositivos Android compatibles
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(kind === 'alert' ? [200, 80, 200] : [110, 50, 110]);
    } catch {
      // ignorar
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes =
      kind === 'message'
        ? [587.33, 880.0] // D5 -> A5 (tono cálido estilo mensajería)
        : kind === 'alert'
        ? [783.99, 659.25, 987.77] // G5 -> E5 -> B5 (aviso vial/carrera)
        : [523.25, 659.25]; // C5 -> E5 (confirmación suave)

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);

      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.24);
    });
  } catch {
    // El navegador bloquea audio antes del primer gesto táctil del usuario
  }
}
