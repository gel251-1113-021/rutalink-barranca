'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X, Send, Users, MessageSquare, CheckCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMapStore } from '../../store/useMapStore';
import { getRealtimeSocket } from '../../lib/realtimeClient';

interface GroupChatModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ChatChannel {
  id: string;
  name: string;
  subtitle: string;
  membersCount: number;
}

interface ChatMessage {
  id: string;
  senderName: string;
  senderRole: string;
  text: string;
  time: string;
  isMine: boolean;
}

const SMART_CHIPS = [
  'Estoy en la esquina',
  '¿Cuántos asientos quedan?',
  'Llego en 3 minutos',
  'Me bajo en el siguiente cruce',
];

export default function GroupChatModal({ isOpen, onClose }: GroupChatModalProps) {
  const { profile } = useAuth();
  const activeProvince = useMapStore((s) => s.activeProvince);

  const channels: ChatChannel[] = [
    {
      id: `general-${activeProvince.ubigeo}`,
      name: `Red Vial ${activeProvince.name}`,
      subtitle: `Coordinación general · UBIGEO ${activeProvince.ubigeo}`,
      membersCount: 42,
    },
    {
      id: `comunidad-${activeProvince.ubigeo}`,
      name: 'Comunidad Estudiantil / Salidas Seguras',
      subtitle: 'Pasajeros y conductores de confianza',
      membersCount: 28,
    },
  ];

  const [selectedChannelId, setSelectedChannelId] = useState(channels[0].id);
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'm1',
      senderName: 'Despacho Central',
      senderRole: 'Despachador',
      text: `Canal activo para la provincia de ${activeProvince.name}. Comparte avisos de ruta, paraderos o solicita asientos.`,
      time: 'Ahora',
      isMine: false,
    },
  ]);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedChannelId(`general-${activeProvince.ubigeo}`);
    setMessages([
      {
        id: `welcome-${activeProvince.ubigeo}`,
        senderName: 'Despacho Central',
        senderRole: 'Despachador',
        text: `Canal activo para la provincia de ${activeProvince.name} (UBIGEO ${activeProvince.ubigeo}). Comparte avisos de ruta, paraderos o coordina salidas seguras.`,
        time: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
        isMine: false,
      },
    ]);
  }, [activeProvince.ubigeo, activeProvince.name]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  // Suscripción en tiempo real a la sala del canal vía Socket.io
  useEffect(() => {
    if (!isOpen) return;
    const sock = getRealtimeSocket();
    if (!sock) return;

    sock.emit('join_group', selectedChannelId);
    const onNewMsg = (incoming: any) => {
      if (!incoming?.text) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [
          ...prev,
          {
            id: incoming.id || `sock-${Date.now()}`,
            senderName: incoming.senderName || 'Usuario',
            senderRole: incoming.senderRole || 'PASAJERO',
            text: incoming.text,
            time:
              incoming.time ||
              new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
            isMine: false,
          },
        ];
      });
    };

    sock.on('new_group_message', onNewMsg);
    return () => {
      sock.off('new_group_message', onNewMsg);
    };
  }, [isOpen, selectedChannelId]);

  if (!isOpen) return null;

  const activeChannel =
    channels.find((c) => c.id === selectedChannelId) || channels[0];

  const sendMessage = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const msgObj: ChatMessage = {
      id: `msg-${Date.now()}`,
      senderName: profile?.full_name || 'Tú',
      senderRole: profile?.active_role || 'PASAJERO',
      text: clean,
      time: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
      isMine: true,
    };
    setMessages((prev) => [...prev, msgObj]);

    const sock = getRealtimeSocket();
    if (sock) {
      sock.emit('send_group_message', {
        groupId: activeChannel.id,
        message: msgObj,
      });
    }
    setInputText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col h-[90dvh] sm:h-[80dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-ink truncate">
                Coordinación vial · {activeProvince.name}
              </h2>
              <p className="text-sm text-muted truncate">
                {activeChannel.name} ({activeChannel.membersCount} participantes)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar chat"
            className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selector horizontal de salas */}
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
                <Users className="w-4 h-4" />
                <span>{ch.name}</span>
              </button>
            );
          })}
        </div>

        {/* Historial de mensajes */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-canvas/50">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.isMine ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-4 py-3 border ${
                  msg.isMine
                    ? 'bg-brand text-white border-brand rounded-br-sm'
                    : 'bg-surface text-ink border-line rounded-bl-sm'
                }`}
              >
                {!msg.isMine && (
                  <div className="text-xs font-bold text-brand mb-1">
                    {msg.senderName} · <span className="text-muted font-medium">{msg.senderRole}</span>
                  </div>
                )}
                <p className="text-[15px] leading-relaxed">{msg.text}</p>
                <div
                  className={`mt-1.5 flex items-center justify-end gap-1 text-xs ${
                    msg.isMine ? 'text-white/80' : 'text-muted'
                  }`}
                >
                  <span>{msg.time}</span>
                  {msg.isMine && <CheckCheck className="w-3.5 h-3.5" />}
                </div>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Píldoras rápidas (Smart Chips) */}
        <div className="px-4 py-2.5 border-t border-line bg-surface flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          {SMART_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => sendMessage(chip)}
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
            sendMessage(inputText);
          }}
          className="px-4 py-3 border-t border-line bg-surface flex items-center gap-2 shrink-0 safe-area-bottom"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Escribe un aviso o mensaje…"
            className="flex-1 h-12 px-4 rounded-xl bg-subtle/60 border border-line text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
          />
          <button
            type="submit"
            disabled={!inputText.trim()}
            aria-label="Enviar mensaje"
            className="h-12 px-5 rounded-xl bg-brand hover:bg-brand-hover text-white font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </form>
      </div>
    </div>
  );
}
