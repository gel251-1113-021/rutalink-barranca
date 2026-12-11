'use client';

import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useToastStore } from '../../store/useToastStore';

export default function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-1.5rem)] max-w-md flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((t) => {
        const toneStyles =
          t.tone === 'success'
            ? 'bg-surface border-brand text-ink'
            : t.tone === 'error'
            ? 'bg-surface border-red-500 text-ink'
            : t.tone === 'warning'
            ? 'bg-surface border-amberway text-ink'
            : 'bg-surface border-line text-ink';

        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'error'
            ? AlertCircle
            : t.tone === 'warning'
            ? AlertTriangle
            : Info;

        const iconColor =
          t.tone === 'success'
            ? 'text-brand'
            : t.tone === 'error'
            ? 'text-red-600'
            : t.tone === 'warning'
            ? 'text-amberway'
            : 'text-ink';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-3.5 rounded-2xl border-2 shadow-2xl flex items-start gap-3 transition-all ${toneStyles}`}
          >
            <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-ink leading-snug">{t.title}</div>
              {t.description && (
                <div className="text-[13px] text-muted mt-0.5 leading-snug">{t.description}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Cerrar alerta"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
