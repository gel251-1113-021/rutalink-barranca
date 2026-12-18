'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  Users,
  Building2,
  Plus,
  MessageSquare,
  CheckCircle2,
  LogOut,
  Trash2,
  Radio,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useMapStore } from '../../store/useMapStore';
import { toast } from '../../store/useToastStore';

interface CommunityGroupsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isGuest: boolean;
  onRequireAuth: () => void;
  onOpenGroupChat: () => void;
  activeLiveGroupId?: string | null;
  onActivateGroupRadar?: (group: { id: string; name: string } | null) => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

export default function CommunityGroupsModal({
  isOpen,
  onClose,
  isGuest,
  onRequireAuth,
  onOpenGroupChat,
  activeLiveGroupId = null,
  onActivateGroupRadar,
}: CommunityGroupsModalProps) {
  const activeProvince = useMapStore((s) => s.activeProvince);
  const [groups, setGroups] = useState<any[]>([]);
  const [filterTab, setFilterTab] = useState<'all' | 'mine'>('all');
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const [membersByGroup, setMembersByGroup] = useState<Record<string, any[]>>({});

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      const headers: Record<string, string> = { 'X-Province-Id': activeProvince.ubigeo };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(`${API_URL}/api/enterprise/provincial-groups`, { headers });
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

  const loadMembers = async (groupId: string) => {
    if (expandedGroupId === groupId) {
      setExpandedGroupId(null);
      return;
    }
    setExpandedGroupId(groupId);
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    const res = await fetch(`${API_URL}/api/enterprise/groups/${encodeURIComponent(groupId)}/members`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const json = await res.json();
      setMembersByGroup((prev) => ({ ...prev, [groupId]: json.members || [] }));
    }
  };

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth();
      return;
    }
    if (newName.trim().length < 3) {
      toast.error('Nombre muy corto', 'Escribe al menos 3 caracteres.');
      return;
    }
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
      if (res.ok && json.group) {
        toast.success('¡Grupo creado!', `Activa "Ver avatares en vivo" para ver a tus compañeros en el mapa.`);
        setNewName('');
        setNewDesc('');
        setShowCreate(false);
        setFilterTab('mine');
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

  const handleLeave = async (groupId: string, groupName: string) => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    const res = await fetch(`${API_URL}/api/enterprise/groups/${encodeURIComponent(groupId)}/leave`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      if (activeLiveGroupId === groupId) onActivateGroupRadar?.(null);
      toast.info('Saliste del grupo', `Dejaste de pertenecer a ${groupName}.`);
      await loadGroups();
    }
  };

  const handleDelete = async (groupId: string, groupName: string) => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    const res = await fetch(`${API_URL}/api/enterprise/groups/${encodeURIComponent(groupId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      if (activeLiveGroupId === groupId) onActivateGroupRadar?.(null);
      toast.info('Grupo eliminado', `${groupName} fue eliminado correctamente.`);
      await loadGroups();
    } else {
      toast.error('No se pudo eliminar', json.error || 'Solo el creador puede eliminarlo.');
    }
  };

  const displayedGroups = filterTab === 'mine' ? groups.filter((g) => g.is_member) : groups;
  const myGroupsCount = groups.filter((g) => g.is_member).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">
                Grupos y Radar Comunitario · {activeProvince.name}
              </h2>
              <p className="text-xs text-muted">
                Crea tu grupo de pasajeros y mira los avatares de todos moviéndose en vivo en el mapa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar grupos"
            className="w-10 h-10 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-3 flex items-center justify-between gap-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle border border-line flex-1 max-w-xs">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`h-9 rounded-lg text-xs font-semibold ${
                filterTab === 'all' ? 'bg-surface text-ink shadow-sm border border-line' : 'text-muted'
              }`}
            >
              Todos ({groups.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('mine')}
              className={`h-9 rounded-lg text-xs font-semibold ${
                filterTab === 'mine' ? 'bg-surface text-ink shadow-sm border border-line' : 'text-muted'
              }`}
            >
              Mis grupos ({myGroupsCount})
            </button>
          </div>
          <button
            type="button"
            onClick={() => (isGuest ? onRequireAuth() : setShowCreate(!showCreate))}
            className="h-10 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4" />
            Crear grupo
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {showCreate && (
            <form
              onSubmit={handleCreateCommunity}
              className="p-4 rounded-2xl bg-subtle/60 border border-brand/40 space-y-3"
            >
              <div className="text-sm font-bold text-ink">
                Nuevo Grupo de Pasajeros (con avatares en vivo en el mapa)
              </div>
              <input
                type="text"
                required
                minLength={3}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Estudiantes UNAB Turno Noche - Supe"
                className="w-full h-11 px-3.5 rounded-xl bg-surface border border-line text-sm text-ink"
              />
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Ruta o propósito (ej. Salida segura 9:00 PM hacia Supe / Pativilca)"
                className="w-full h-11 px-3.5 rounded-xl bg-surface border border-line text-sm text-ink"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={creating}
                  className="flex-1 h-11 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold disabled:opacity-60"
                >
                  {creating ? 'Creando…' : 'Crear grupo ahora'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="h-11 px-4 rounded-xl border border-line bg-surface text-sm font-semibold text-muted"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando grupos…</div>
          ) : displayedGroups.length === 0 ? (
            <div className="p-6 rounded-2xl bg-subtle/50 border border-line text-center space-y-1">
              <p className="text-base font-semibold text-ink">
                {filterTab === 'mine' ? 'Todavía no perteneces a ningún grupo' : `Aún no hay grupos en ${activeProvince.name}`}
              </p>
              <p className="text-sm text-muted">
                Crea tu propio grupo comunitario de pasajeros para coordinar y verse en vivo en el mapa.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {displayedGroups.map((g) => {
                const isEnterprise = g.type === 'EMPRESARIAL';
                const isRadarActive = activeLiveGroupId === g.id;
                const members = membersByGroup[g.id] || [];
                return (
                  <div
                    key={g.id}
                    className={`p-4 rounded-2xl bg-surface border space-y-3 ${
                      isRadarActive ? 'border-brand ring-1 ring-brand/40' : 'border-line'
                    }`}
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
                          <div className="text-base font-bold text-ink truncate flex items-center gap-2">
                            <span>{g.name}</span>
                            {g.is_member && (
                              <span className="px-2 py-0.5 rounded-full bg-brand/10 text-brand text-[10px] font-bold">
                                Miembro
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted mt-0.5">
                            {isEnterprise ? 'Empresa / Comité' : 'Comunidad de Pasajeros'} ·{' '}
                            {g.members_count || 0} miembro(s)
                            {g.stops_count > 0 ? ` · ${g.stops_count} paradero(s)` : ''}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => loadMembers(g.id)}
                        className="h-8 px-2.5 rounded-lg border border-line bg-subtle text-xs font-semibold text-ink flex items-center gap-1 shrink-0"
                      >
                        Miembros
                        {expandedGroupId === g.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {g.description && <p className="text-sm text-muted leading-relaxed">{g.description}</p>}

                    {expandedGroupId === g.id && (
                      <div className="p-3 rounded-xl bg-subtle/60 border border-line space-y-1.5">
                        <div className="text-xs font-bold text-muted uppercase">Integrantes del grupo</div>
                        {members.length === 0 ? (
                          <div className="text-xs text-muted">Cargando integrantes…</div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {members.map((m) => (
                              <span
                                key={m.user_id}
                                className="px-2.5 py-1 rounded-full bg-surface border border-line text-xs font-semibold text-ink"
                              >
                                {m.full_name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {!g.is_member ? (
                        <button
                          type="button"
                          onClick={() => handleJoin(g.id, g.name)}
                          className="flex-1 h-10 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Unirme al grupo
                        </button>
                      ) : (
                        <>
                          {onActivateGroupRadar && (
                            <button
                              type="button"
                              onClick={() => {
                                onActivateGroupRadar(isRadarActive ? null : { id: g.id, name: g.name });
                                if (!isRadarActive) onClose();
                              }}
                              className={`flex-1 h-10 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
                                isRadarActive
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-brand hover:bg-brand-hover text-white'
                              }`}
                            >
                              <Radio className="w-4 h-4" />
                              {isRadarActive ? 'Radar en vivo activo (Detener)' : 'Ver avatares en vivo en mapa'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenGroupChat();
                            }}
                            className="h-10 px-3.5 rounded-xl bg-subtle border border-line text-xs font-semibold text-ink flex items-center gap-1.5"
                          >
                            <MessageSquare className="w-4 h-4 text-brand" />
                            Chat
                          </button>
                          {g.is_creator ? (
                            <button
                              type="button"
                              onClick={() => handleDelete(g.id, g.name)}
                              className="h-10 px-3 rounded-xl border border-red-300 bg-red-50 text-xs font-semibold text-red-700 flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Eliminar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleLeave(g.id, g.name)}
                              className="h-10 px-3 rounded-xl border border-line bg-surface text-xs font-semibold text-muted hover:text-red-600 flex items-center gap-1"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              Salir
                            </button>
                          )}
                        </>
                      )}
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
