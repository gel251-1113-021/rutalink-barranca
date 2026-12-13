'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { X, Users, Building2, Plus, MessageSquare, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useMapStore } from '../../store/useMapStore';
import { toast } from '../../store/useToastStore';

interface CommunityGroupsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isGuest: boolean;
  onRequireAuth: () => void;
  onOpenGroupChat: () => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

export default function CommunityGroupsModal({
  isOpen,
  onClose,
  isGuest,
  onRequireAuth,
  onOpenGroupChat,
}: CommunityGroupsModalProps) {
  const activeProvince = useMapStore((s) => s.activeProvince);
  const [groups, setGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/enterprise/provincial-groups`, {
        headers: { 'X-Province-Id': activeProvince.ubigeo },
      });
      if (res.ok) {
        const json = await res.json();
        setGroups(Array.isArray(json.groups) ? json.groups : []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeProvince.ubigeo]);

  useEffect(() => {
    if (isOpen) loadGroups();
  }, [isOpen, loadGroups]);

  if (!isOpen) return null;

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth();
      return;
    }
    if (newName.trim().length < 3) return;
    setCreating(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;

      const res = await fetch(`${API_URL}/api/enterprise/community-groups`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Province-Id': activeProvince.ubigeo,
        },
        body: JSON.stringify({
          name: newName.trim(),
          description: newDesc.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('Grupo comunitario creado', `${newName.trim()} ya está activo en ${activeProvince.name}.`);
        setNewName('');
        setNewDesc('');
        setShowCreate(false);
        await loadGroups();
      } else {
        toast.error('No se pudo crear', json.error || 'Intenta nuevamente.');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (groupId: string, groupName: string) => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;

    const res = await fetch(`${API_URL}/api/enterprise/groups/${encodeURIComponent(groupId)}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      toast.success('Te uniste al grupo', `Ahora eres miembro de ${groupName}.`);
      await loadGroups();
    } else {
      toast.error('No se pudo unir', 'Intenta nuevamente.');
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
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">
                Grupos y Empresas · {activeProvince.name}
              </h2>
              <p className="text-sm text-muted">
                Comunidades de pasajeros y comités formales en tu provincia activa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar grupos"
            className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Botón para crear Grupo Comunitario de Pasajeros */}
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-semibold text-ink">
              {groups.length} grupo(s) en {activeProvince.name}
            </div>
            <button
              type="button"
              onClick={() => (isGuest ? onRequireAuth() : setShowCreate(!showCreate))}
              className="h-10 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              Crear comunidad
            </button>
          </div>

          {showCreate && (
            <form
              onSubmit={handleCreateCommunity}
              className="p-4 rounded-2xl bg-subtle/60 border border-brand/40 space-y-3"
            >
              <div className="text-sm font-bold text-ink">
                Nuevo Grupo Comunitario de Pasajeros
              </div>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Estudiantes UNAB Turno Noche - Supe"
                className="w-full h-11 px-3.5 rounded-xl bg-surface border border-line text-sm text-ink"
              />
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Descripción breve (ruta habitual, horarios de salida segura)"
                className="w-full h-11 px-3.5 rounded-xl bg-surface border border-line text-sm text-ink"
              />
              <button
                type="submit"
                disabled={creating}
                className="w-full h-11 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold disabled:opacity-60"
              >
                {creating ? 'Creando comunidad…' : 'Crear grupo comunitario'}
              </button>
            </form>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando grupos…</div>
          ) : groups.length === 0 ? (
            <div className="p-6 rounded-2xl bg-subtle/50 border border-line text-center space-y-1">
              <p className="text-base font-semibold text-ink">Aún no hay grupos en {activeProvince.name}</p>
              <p className="text-sm text-muted">
                Sé el primero en crear una comunidad de pasajeros o registrar una empresa.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {groups.map((g) => {
                const isEnterprise = g.type === 'EMPRESARIAL';
                return (
                  <div
                    key={g.id}
                    className="p-4 rounded-2xl bg-surface border border-line space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isEnterprise ? 'bg-brand/10 text-brand' : 'bg-amberway/10 text-amberway'
                          }`}
                        >
                          {isEnterprise ? <Building2 className="w-5 h-5" /> : <Users className="w-5 h-5" />}
                        </div>
                        <div className="min-w-0">
                          <div className="text-base font-bold text-ink truncate">{g.name}</div>
                          <div className="text-xs text-muted mt-0.5">
                            {isEnterprise ? 'Empresa / Comité' : 'Comunidad de Pasajeros'} ·{' '}
                            {g.members_count || 0} miembros · {g.stops_count || 0} paraderos
                          </div>
                        </div>
                      </div>
                      {g.fare_range && (
                        <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-subtle text-brand font-semibold shrink-0">
                          {g.fare_range}
                        </span>
                      )}
                    </div>

                    {g.description && (
                      <p className="text-sm text-muted leading-relaxed">{g.description}</p>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleJoin(g.id, g.name)}
                        className="flex-1 h-10 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Unirme
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenGroupChat();
                        }}
                        className="h-10 px-4 rounded-xl bg-subtle hover:bg-canvas border border-line text-sm font-semibold text-ink flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-4 h-4 text-brand" />
                        Chat
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
