'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Send, Users, MessageSquare, CheckCheck, RefreshCw, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMapStore } from '../../store/useMapStore';
import { supabase } from '../../lib/supabase';
import { connectRealtimeSocket } from '../../lib/realtimeClient';
import { toast } from '../../store/useToastStore';

interface GroupChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  directTarget?: { userId: string; userName: string } | null;
}

interface ChatChannel {
  id: string;
  name: string;
  subtitle: string;
  isDirect?: boolean;
}

interface ChatMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  message: string;
  created_at: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

const SMART_CHIPS = [
  'Estoy en la esquina',
  '¿Cuántos asientos quedan?',
  'Llego en 3 minutos',
  'Me bajo en el siguiente cruce',
];

export default function GroupChatModal({ isOpen, onClose, directTarget }: GroupChatModalProps) {
  const { user } = useAuth();
  const activeProvince = useMapStore((s) => s.activeProvince);

  const [inboxChannels, setInboxChannels] = useState<ChatChannel[]>([]);

  const channels: ChatChannel[] = useMemo(() => {
    const base: ChatChannel[] = [
      {
        id: `general-${activeProvince.ubigeo}`,
        name: `Red Vial ${activeProvince.name}`,
        subtitle: `Canal público provincial · UBIGEO ${activeProvince.ubigeo}`,
      },
      {
        id: `comunidad-${activeProvince.ubigeo}`,
        name: 'Comunidad / Salidas Seguras',
        subtitle: 'Pasajeros y conductores de confianza',
      },
    ];

    const merged: ChatChannel[] = [];
    if (directTarget && user?.id && directTarget.userId !== user.id) {
      const pair = [user.id, directTarget.userId].sort().join('_');
      merged.push({
        id: `dm_${pair}`,
        name: directTarget.userName,
        subtitle: 'Mensaje directo 1 a 1',
        isDirect: true,
      });
    }

    for (const ic of inboxChannels) {
      if (!merged.some((m) => m.id === ic.id)) {
        merged.push(ic);
      }
    }

    return [...merged, ...base];
  }, [activeProvince.ubigeo, activeProvince.name, directTarget, inboxChannels, user?.id]);

  const [selectedChannelId, setSelectedChannelId] = useState(channels[0].id);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [inputText, setInputText] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Cargar bandeja de conversaciones 1 a 1 del usuario
  const loadInbox = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    const res = await fetch(`${API_URL}/api/chat/inbox`, {
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => null);
    if (res?.ok) {
      const json = await res.json();
      const list: ChatChannel[] = (json.conversations || []).map((c: any) => ({
        id: c.channelKey,
        name: c.peerName,
        subtitle: c.lastMessage || 'Conversación privada',
        isDirect: true,
      }));
      setInboxChannels(list);
    }
  }, []);

  useEffect(() => {
    if (isOpen) loadInbox();
  }, [isOpen, loadInbox]);

  useEffect(() => {
    if (directTarget && user?.id && directTarget.userId !== user.id) {
      const pair = [user.id, directTarget.userId].sort().join('_');
      setSelectedChannelId(`dm_${pair}`);
    } else if (!channels.some((c) => c.id === selectedChannelId)) {
      setSelectedChannelId(channels[0].id);
    }
  }, [channels, directTarget, selectedChannelId, user?.id]);

  const loadHistory = useCallback(
    async (channelId: string) => {
      setLoading(true);
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        const res = await fetch(`${API_URL}/api/chat/channel/${encodeURIComponent(channelId)}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Province-Id': activeProvince.ubigeo,
          },
        });
        if (res.ok) {
          const json = await res.json();
          setMessages(Array.isArray(json.messages) ? json.messages : []);
        }
      } finally {
        setLoading(false);
      }
    },
    [activeProvince.ubigeo]
  );

  useEffect(() => {
    if (!isOpen) return;
    loadHistory(selectedChannelId);

    let active = true;
    let boundSock: any = null;

    const onIncoming = (incoming: any) => {
      if (!active || !incoming?.message) return;
      if (incoming.channel_key && incoming.channel_key !== selectedChannelId) {
        if (String(incoming.channel_key).startsWith('dm_')) {
          loadInbox();
        }
        return;
      }
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [...prev, incoming as ChatMessage];
      });
    };

    connectRealtimeSocket(activeProvince.ubigeo).then((sock) => {
      if (!active) return;
      boundSock = sock;
      sock.emit('join_group', selectedChannelId);
      sock.on('new_group_message', onIncoming);
      sock.on('direct_message_received', onIncoming);
    });

    return () => {
      active = false;
      if (boundSock) {
        boundSock.off('new_group_message', onIncoming);
        boundSock.off('direct_message_received', onIncoming);
      }
    };
  }, [isOpen, selectedChannelId, activeProvince.ubigeo, loadHistory, loadInbox]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  if (!isOpen) return null;

  const activeChannel = channels.find((c) => c.id === selectedChannelId) || channels[0];

  const handleSend = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;

    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      toast.error('Sesión requerida', 'Inicia sesión para enviar mensajes.');
      return;
    }

    setSending(true);
    setInputText('');
    try {
      const res = await fetch(`${API_URL}/api/chat/channel/${encodeURIComponent(activeChannel.id)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Province-Id': activeProvince.ubigeo,
        },
        body: JSON.stringify({ message: clean }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('No se pudo enviar', json.error || 'Intenta nuevamente.');
        setInputText(clean);
      } else if (json.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === json.message.id) ? prev : [...prev, json.message]
        );
        if (activeChannel.isDirect) loadInbox();
      }
    } catch {
      toast.error('Error de red', 'No se pudo conectar con el servidor de mensajería.');
      setInputText(clean);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col h-[90dvh] sm:h-[82dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-ink truncate">{activeChannel.name}</h2>
              <p className="text-sm text-muted truncate">{activeChannel.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                loadInbox();
                loadHistory(activeChannel.id);
              }}
              aria-label="Actualizar mensajes"
              className="w-10 h-10 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar chat"
              className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Bandeja de chats (Directos 1 a 1 + Canales provinciales) */}
        <div className="px-4 py-2.5 border-b border-line bg-subtle/40 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          {channels.map((ch) => {
            const selected = ch.id === activeChannel.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChannelId(ch.id)}
                className={`h-10 px-4 rounded-xl border text-sm font-semibold whitespace-nowrap flex items-center gap-2 transition-colors ${
                  selected
                    ? 'bg-brand text-white border-brand'
                    : 'bg-surface text-ink border-line hover:bg-subtle'
                }`}
              >
                {ch.isDirect ? <User className="w-4 h-4" /> : <Users className="w-4 h-4" />}
                <span>{ch.name}</span>
              </button>
            );
          })}
        </div>

        {/* Historial */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-canvas/50">
          {loading && messages.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted">Cargando conversación…</div>
          ) : messages.length === 0 ? (
            <div className="py-12 text-center space-y-1">
              <p className="text-base font-semibold text-ink">Sin mensajes todavía</p>
              <p className="text-sm text-muted">
                Escribe un mensaje para iniciar la conversación en tiempo real.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = Boolean(user?.id && msg.sender_id === user.id);
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-4 py-3 border ${
                      isMine
                        ? 'bg-brand text-white border-brand rounded-br-sm'
                        : 'bg-surface text-ink border-line rounded-bl-sm'
                    }`}
                  >
                    {!isMine && (
                      <div className="text-xs font-bold text-brand mb-1">
                        {msg.sender_name} ·{' '}
                        <span className="text-muted font-medium">
                          {msg.sender_role.replace(/_/g, ' ')}
                        </span>
                      </div>
                    )}
                    <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                    <div
                      className={`mt-1.5 flex items-center justify-end gap-1 text-xs ${
                        isMine ? 'text-white/80' : 'text-muted'
                      }`}
                    >
                      <span>
                        {new Date(msg.created_at).toLocaleTimeString('es-PE', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isMine && <CheckCheck className="w-3.5 h-3.5" />}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Píldoras rápidas */}
        <div className="px-4 py-2.5 border-t border-line bg-surface flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          {SMART_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => handleSend(chip)}
              className="h-9 px-3.5 rounded-full bg-subtle hover:bg-canvas border border-line text-sm font-medium text-ink whitespace-nowrap transition-colors"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Barra de envío */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(inputText);
          }}
          className="px-4 py-3 border-t border-line bg-surface flex items-center gap-2 shrink-0 safe-area-bottom"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Escribe un mensaje…"
            className="flex-1 h-12 px-4 rounded-xl bg-subtle/60 border border-line text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || sending}
            aria-label="Enviar mensaje"
            className="h-12 px-5 rounded-xl bg-brand hover:bg-brand-hover text-white font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{sending ? '…' : 'Enviar'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
