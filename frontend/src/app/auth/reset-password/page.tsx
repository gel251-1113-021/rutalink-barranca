'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Lock, CheckCircle2, AlertCircle, ArrowLeft } from 'lucide-react';
import { supabase } from '../../../lib/supabase';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        setError(updateErr.message);
      } else {
        setDone(true);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[100dvh] w-full bg-canvas text-ink flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface border border-line rounded-2xl shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand text-white font-extrabold text-lg flex items-center justify-center">
            R
          </div>
          <div>
            <h1 className="text-xl font-bold text-ink">Nueva contraseña</h1>
            <p className="text-sm text-muted">RutaLink Perú</p>
          </div>
        </div>

        {done ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-brand/10 border border-brand/30 text-brand text-sm flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <span>Tu contraseña se actualizó correctamente. Ya puedes iniciar sesión.</span>
            </div>
            <Link
              href="/"
              className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Volver al mapa
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-ink">Contraseña nueva</label>
              <div className="relative">
                <Lock className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-ink">Confirmar contraseña</label>
              <div className="relative">
                <Lock className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors disabled:opacity-60"
            >
              {loading ? 'Guardando…' : 'Guardar nueva contraseña'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
