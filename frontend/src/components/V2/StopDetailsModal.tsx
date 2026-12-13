'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  MapPin,
  Phone,
  MessageSquare,
  Car,
  Building2,
  UserCheck,
  Navigation,
} from 'lucide-react';
import { encodePlusCode } from '../../lib/geo/plusCodes';

interface StopDetailsModalProps {
  stopId: string | null;
  onClose: () => void;
  onOpenDirectChat: (target: { userId: string; userName: string }) => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

function formatPeruPhone(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.startsWith('51') ? digits : `51${digits}`;
}

export default function StopDetailsModal({
  stopId,
  onClose,
  onOpenDirectChat,
}: StopDetailsModalProps) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{
    stop: any;
    contacts: any[];
    affiliatedDrivers: any[];
  } | null>(null);

  useEffect(() => {
    if (!stopId) {
      setData(null);
      return;
    }
    let active = true;
    setLoading(true);
    fetch(`${API_URL}/api/stops/${encodeURIComponent(stopId)}/details`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.stop) setData(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [stopId]);

  if (!stopId) return null;

  const stop = data?.stop;
  const plusCode =
    stop && Number.isFinite(Number(stop.latitude)) && Number.isFinite(Number(stop.longitude))
      ? encodePlusCode(Number(stop.latitude), Number(stop.longitude))
      : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-5 border-b border-line flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-ink truncate">
                {stop?.name || 'Información del paradero'}
              </h2>
              <p className="text-sm text-muted truncate">
                {stop?.address_reference || stop?.type || 'Paradero demarcado oficial'}
              </p>
              {plusCode && (
                <div className="mt-1 font-mono text-xs text-brand font-semibold">
                  Plus Code: {plusCode}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar paradero"
            className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {loading ? (
            <div className="py-10 text-center text-sm text-muted">Cargando detalles del paradero…</div>
          ) : !stop ? (
            <div className="py-10 text-center text-sm text-muted">
              No se pudo cargar la ficha de este paradero.
            </div>
          ) : (
            <>
              {/* Empresa / Comité asociado */}
              {stop.group_name && (
                <div className="p-4 rounded-2xl bg-subtle/60 border border-line space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-base font-bold text-ink">
                      <Building2 className="w-4 h-4 text-brand" />
                      <span>{stop.group_name}</span>
                    </div>
                    {stop.group_fare_range && (
                      <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-surface border border-line text-brand">
                        {stop.group_fare_range}
                      </span>
                    )}
                  </div>
                  {stop.group_description && (
                    <p className="text-sm text-muted">{stop.group_description}</p>
                  )}
                  {stop.group_phone && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <a
                        href={`tel:+${formatPeruPhone(stop.group_phone)}`}
                        className="h-11 rounded-xl bg-surface hover:bg-canvas border border-line text-sm font-semibold text-ink flex items-center justify-center gap-2"
                      >
                        <Phone className="w-4 h-4 text-brand" />
                        Llamar central
                      </a>
                      <a
                        href={`https://wa.me/${formatPeruPhone(stop.group_phone)}?text=${encodeURIComponent(
                          `Hola ${stop.group_name}, consulto desde RutaLink por el paradero ${stop.name}.`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-11 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold flex items-center justify-center gap-2"
                      >
                        <MessageSquare className="w-4 h-4" />
                        WhatsApp central
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Encargado de Paradero / Administrador */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-brand" />
                  Encargado de paradero y administración
                </h3>
                {data?.contacts && data.contacts.length > 0 ? (
                  <div className="space-y-2">
                    {data.contacts.map((c) => {
                      const tel = formatPeruPhone(c.phone);
                      return (
                        <div
                          key={c.user_id}
                          className="p-3.5 rounded-xl bg-surface border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-bold text-ink">{c.full_name}</div>
                            <div className="text-xs text-muted">
                              {String(c.role || '').replace(/_/g, ' ')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {tel && (
                              <>
                                <a
                                  href={`tel:+${tel}`}
                                  className="h-9 px-3 rounded-lg bg-subtle border border-line text-xs font-semibold text-ink flex items-center gap-1"
                                >
                                  <Phone className="w-3.5 h-3.5 text-brand" />
                                  Llamar
                                </a>
                                <a
                                  href={`https://wa.me/${tel}?text=${encodeURIComponent(
                                    `Hola ${c.full_name}, consulto desde RutaLink sobre el paradero ${stop.name}.`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-9 px-3 rounded-lg bg-brand text-white text-xs font-semibold flex items-center gap-1"
                                >
                                  WhatsApp
                                </a>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenDirectChat({ userId: c.user_id, userName: c.full_name });
                              }}
                              className="h-9 px-3 rounded-lg bg-brand/10 border border-brand/30 text-brand text-xs font-semibold flex items-center gap-1"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Chat app
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted">
                    Este paradero aún no tiene un encargado asignado.
                  </p>
                )}
              </div>

              {/* Conductores afiliados */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                  <Car className="w-4 h-4 text-amberway" />
                  Conductores afiliados ({data?.affiliatedDrivers?.length || 0})
                </h3>
                {data?.affiliatedDrivers && data.affiliatedDrivers.length > 0 ? (
                  <div className="space-y-2">
                    {data.affiliatedDrivers.map((d) => {
                      const tel = formatPeruPhone(d.phone);
                      return (
                        <div
                          key={`${d.user_id}-${d.vehicle_id || 'nv'}`}
                          className="p-3.5 rounded-xl bg-subtle/50 border border-line space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-ink">{d.full_name}</div>
                              <div className="text-xs text-muted">
                                {d.brand_model || 'Vehículo afiliado'}{' '}
                                {d.plate ? `· Placa ${d.plate}` : ''}
                              </div>
                            </div>
                            {d.totalSeats > 0 && (
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-surface border border-line text-brand">
                                {d.freeSeats}/{d.totalSeats} libres
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            {tel && (
                              <>
                                <a
                                  href={`tel:+${tel}`}
                                  className="h-9 px-3 rounded-lg bg-surface border border-line text-xs font-semibold text-ink flex items-center gap-1"
                                >
                                  <Phone className="w-3.5 h-3.5 text-brand" />
                                  Llamar
                                </a>
                                <a
                                  href={`https://wa.me/${tel}?text=${encodeURIComponent(
                                    `Hola ${d.full_name}, te contacto desde el paradero ${stop.name} en RutaLink.`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-9 px-3 rounded-lg bg-brand text-white text-xs font-semibold"
                                >
                                  WhatsApp
                                </a>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenDirectChat({ userId: d.user_id, userName: d.full_name });
                              }}
                              className="h-9 px-3 rounded-lg bg-surface border border-line text-xs font-semibold text-brand flex items-center gap-1"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                              Chat interno
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted">
                    Aún no hay conductores afiliados registrados en este paradero.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
