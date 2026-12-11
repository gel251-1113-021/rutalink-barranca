'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { X, Building2, Ticket, Clock, Copy, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useMapStore } from '../../store/useMapStore';
import { toast } from '../../store/useToastStore';

interface AdminEnterpriseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

export default function AdminEnterpriseModal({ isOpen, onClose }: AdminEnterpriseModalProps) {
  const activeProvince = useMapStore((s) => s.activeProvince);
  const [group, setGroup] = useState<any | null>(null);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [dispatchers, setDispatchers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Formulario de nuevo despachador TBAC
  const [dispEmail, setDispEmail] = useState('');
  const [shiftStart, setShiftStart] = useState('06:00');
  const [shiftEnd, setShiftEnd] = useState('18:00');
  const [creatingDisp, setCreatingDisp] = useState(false);

  const loadEnterprise = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await fetch(`${API_URL}/api/enterprise/my-group`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setGroup(json.group);
        setInvitations(json.invitations || []);
        setDispatchers(json.dispatchers || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) loadEnterprise();
  }, [isOpen, loadEnterprise]);

  if (!isOpen) return null;

  const handleGenerateInvite = async () => {
    if (!group?.id) return;
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;

    const res = await fetch(`${API_URL}/api/enterprise/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Province-Id': activeProvince.ubigeo,
      },
      body: JSON.stringify({ groupId: group.id, maxUses: 5, daysValid: 7 }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.invitation) {
      toast.success('Código generado', `Comparte ${json.invitation.code} con tus choferes afiliados.`);
      await loadEnterprise();
    } else {
      toast.error('No se pudo generar código', json.error || 'Intenta nuevamente.');
    }
  };

  const handleCreateDispatcher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!group?.id || !dispEmail.trim()) return;
    setCreatingDisp(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;

      const res = await fetch(`${API_URL}/api/enterprise/dispatchers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          groupId: group.id,
          assignedEmail: dispEmail.trim().toLowerCase(),
          shiftStart,
          shiftEnd,
          daysOfWeek: [1, 2, 3, 4, 5, 6],
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(
          'Credencial TBAC enviada',
          `Se notificó a ${dispEmail.trim()} su turno de ${shiftStart} a ${shiftEnd}.`
        );
        setDispEmail('');
        await loadEnterprise();
      } else {
        toast.error('No se pudo crear credencial', json.error || 'Verifica los datos.');
      }
    } finally {
      setCreatingDisp(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">
                {group?.name || 'Gestión de Empresa / Comité'}
              </h2>
              <p className="text-sm text-muted">
                Códigos de afiliación y credenciales TBAC para Encargados de Paradero
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de empresa"
            className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {loading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando datos de tu empresa…</div>
          ) : !group ? (
            <div className="p-5 rounded-2xl bg-subtle border border-line text-sm text-muted">
              Aún no tienes una empresa registrada. Regístrate como Administrador de Empresa para crear tu comité automáticamente.
            </div>
          ) : (
            <>
              {/* 1. Códigos de invitación para Conductores Afiliados */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-ink flex items-center gap-2">
                      <Ticket className="w-4 h-4 text-amberway" />
                      Códigos para Conductores Afiliados
                    </h3>
                    <p className="text-xs text-muted">
                      Los conductores necesitan uno de estos códigos para afiliarse a tu empresa.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateInvite}
                    className="h-10 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    Generar
                  </button>
                </div>

                {invitations.length === 0 ? (
                  <div className="p-4 rounded-xl bg-subtle/50 border border-line text-sm text-muted">
                    No hay códigos activos. Genera uno para afiliar conductores.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {invitations.map((inv) => (
                      <div
                        key={inv.id}
                        className="px-4 py-3 rounded-xl bg-subtle/50 border border-line flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-mono text-base font-bold text-ink">{inv.code}</div>
                          <div className="text-xs text-muted">
                            Usos: {inv.uses_count}/{inv.max_uses} · Expira:{' '}
                            {new Date(inv.expires_at).toLocaleDateString('es-PE')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(inv.code);
                            toast.success('Código copiado', inv.code);
                          }}
                          className="h-9 px-3 rounded-lg bg-surface border border-line text-xs font-semibold text-ink flex items-center gap-1.5"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Copiar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Credenciales TBAC de Encargado de Paradero */}
              <div className="space-y-3 pt-4 border-t border-line">
                <div>
                  <h3 className="text-base font-bold text-ink flex items-center gap-2">
                    <Clock className="w-4 h-4 text-brand" />
                    Encargados de Paradero (Candado Horario TBAC)
                  </h3>
                  <p className="text-xs text-muted">
                    Asocia el correo del encargado a su turno fijo. Fuera de turno, su misma cuenta opera como Pasajero.
                  </p>
                </div>

                <form onSubmit={handleCreateDispatcher} className="p-4 rounded-2xl bg-subtle/50 border border-line space-y-3">
                  <input
                    type="email"
                    required
                    value={dispEmail}
                    onChange={(e) => setDispEmail(e.target.value)}
                    placeholder="Correo del encargado (ej. encargado@gmail.com)"
                    className="w-full h-11 px-3.5 rounded-xl bg-surface border border-line text-sm text-ink"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">Inicio turno</label>
                      <input
                        type="time"
                        value={shiftStart}
                        onChange={(e) => setShiftStart(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-surface border border-line font-mono text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">Fin turno</label>
                      <input
                        type="time"
                        value={shiftEnd}
                        onChange={(e) => setShiftEnd(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-surface border border-line font-mono text-sm text-ink"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={creatingDisp}
                    className="w-full h-11 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold disabled:opacity-60"
                  >
                    {creatingDisp ? 'Acreditando y enviando correo…' : 'Crear credencial TBAC y notificar'}
                  </button>
                </form>

                {dispatchers.length > 0 && (
                  <div className="space-y-2">
                    {dispatchers.map((d) => (
                      <div
                        key={d.id}
                        className="px-4 py-3 rounded-xl bg-surface border border-line flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink truncate">{d.assigned_email}</div>
                          <div className="text-xs text-muted font-mono">
                            Turno: {String(d.shift_start).slice(0, 5)} – {String(d.shift_end).slice(0, 5)} · {d.invite_code}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-brand/10 text-brand text-xs font-bold shrink-0">
                          TBAC Activo
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
