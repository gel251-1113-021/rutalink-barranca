'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  Navigation,
  MapPin,
  ShieldCheck,
  Trash2,
  MessageSquare,
  Check,
  RefreshCw,
  PawPrint,
  Package,
} from 'lucide-react';
import { useMapStore } from '../../store/useMapStore';
import { supabase } from '../../lib/supabase';
import { toast } from '../../store/useToastStore';

export interface TargetDriverForRide {
  driverId: string;
  driverName: string;
  vehicleId?: string;
  plate?: string;
  baseFare?: number;
  expressFare?: number;
}

interface ActiveRidesModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDriver?: boolean;
  targetDriver?: TargetDriverForRide | null;
  initialTab?: 'new' | 'passenger' | 'driver';
  onOpenDirectChat?: (target: { userId: string; userName: string }) => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

const QUICK_DRIVER_REPLIES = [
  'Llego en 3 minutos',
  'Espera en la esquina',
  'Estoy pasando cerca',
  'Unidad llena, pasa el siguiente',
];

export default function ActiveRidesModal({
  isOpen,
  onClose,
  isDriver = false,
  targetDriver = null,
  initialTab,
  onOpenDirectChat,
}: ActiveRidesModalProps) {
  const activeProvince = useMapStore((s) => s.activeProvince);

  const [tab, setTab] = useState<'new' | 'passenger' | 'driver'>(
    initialTab || (isDriver && !targetDriver ? 'driver' : 'new')
  );
  const [requestType, setRequestType] = useState<'ASIENTO' | 'CARRERA_EXPRESO'>('ASIENTO');
  const [seatsRequested, setSeatsRequested] = useState(1);
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [fare, setFare] = useState(String(targetDriver?.baseFare ?? 3));
  const [hasPets, setHasPets] = useState(false);
  const [hasCargo, setHasCargo] = useState(false);
  const [notes, setNotes] = useState('');

  const [asPassenger, setAsPassenger] = useState<any[]>([]);
  const [asDriver, setAsDriver] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [counterPrices, setCounterPrices] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    if (initialTab) setTab(initialTab);
    else if (targetDriver) setTab('new');
    else if (isDriver) setTab('driver');
    else setTab('new');

    if (targetDriver) {
      setFare(String(requestType === 'ASIENTO' ? targetDriver.baseFare ?? 3 : targetDriver.expressFare ?? 8));
    }
  }, [isOpen, initialTab, targetDriver, isDriver, requestType]);

  const loadRides = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await fetch(`${API_URL}/api/rides/my`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Province-Id': activeProvince.ubigeo,
        },
      });
      if (res.ok) {
        const json = await res.json();
        setAsPassenger(Array.isArray(json.asPassenger) ? json.asPassenger : []);
        setAsDriver(Array.isArray(json.asDriver) ? json.asDriver : []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeProvince.ubigeo]);

  useEffect(() => {
    if (isOpen) loadRides();
  }, [isOpen, loadRides]);

  if (!isOpen) return null;

  const handleCreateRide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!origin.trim() || !destination.trim()) return;

    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      toast.error('Sesión requerida', 'Inicia sesión para reservar o pedir una carrera.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/rides/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Province-Id': activeProvince.ubigeo,
        },
        body: JSON.stringify({
          request_type: requestType,
          seats_requested: seatsRequested,
          origin: origin.trim(),
          destination: destination.trim(),
          proposed_fare: Math.max(0.5, parseFloat(fare) || 3),
          has_pets: hasPets,
          has_cargo: hasCargo,
          notes: notes.trim() || undefined,
          driver_id: targetDriver?.driverId || null,
          vehicle_id: targetDriver?.vehicleId || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('Solicitud rechazada', json.error || 'No se pudo enviar tu solicitud.');
        return;
      }

      toast.success(
        targetDriver ? `Solicitud enviada a ${targetDriver.driverName}` : 'Solicitud publicada en vivo',
        `PIN de abordaje seguro: ${json.ride?.security_pin || 'generado'}.`
      );
      setOrigin('');
      setDestination('');
      setNotes('');
      setTab('passenger');
      await loadRides();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDriverRespond = async (
    rideId: string,
    status: 'ACEPTADO' | 'CONTRAOFERTA' | 'RECHAZADO',
    driverReply?: string
  ) => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;

    const customFare = counterPrices[rideId] ? parseFloat(counterPrices[rideId]) : undefined;
    const res = await fetch(`${API_URL}/api/rides/${encodeURIComponent(rideId)}/respond`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Province-Id': activeProvince.ubigeo,
      },
      body: JSON.stringify({
        status,
        driver_fare: Number.isFinite(customFare) ? customFare : undefined,
        driver_reply: driverReply,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success('Respuesta enviada al pasajero', driverReply || `Estado: ${status}`);
      await loadRides();
    } else {
      toast.error('No se pudo responder', json.error || 'Intenta nuevamente.');
    }
  };

  const handleCancelRide = async (rideId: string) => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    const res = await fetch(`${API_URL}/api/rides/${encodeURIComponent(rideId)}/cancel`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      toast.info('Solicitud cancelada', 'Tu pedido fue cancelado correctamente.');
      await loadRides();
    }
  };

  const pendingDriverCount = asDriver.filter((r) => r.status === 'PENDIENTE').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
              <Navigation className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-ink truncate">
                Reservas y Carreras · {activeProvince.name}
              </h2>
              <p className="text-sm text-muted truncate">
                {targetDriver
                  ? `Directo con ${targetDriver.driverName} (${targetDriver.plate || 'Unidad'})`
                  : 'Coordinación en tiempo real con PIN seguro'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadRides}
              aria-label="Actualizar"
              className="w-10 h-10 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Pestañas */}
        <div className="px-6 pt-4">
          <div className={`grid ${isDriver ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 rounded-xl bg-subtle border border-line`}>
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`h-11 rounded-lg text-sm font-semibold transition-colors ${
                tab === 'new' ? 'bg-surface text-ink shadow-sm border border-line' : 'text-muted hover:text-ink'
              }`}
            >
              Pedir / Reservar
            </button>
            <button
              type="button"
              onClick={() => setTab('passenger')}
              className={`h-11 rounded-lg text-sm font-semibold transition-colors ${
                tab === 'passenger' ? 'bg-surface text-ink shadow-sm border border-line' : 'text-muted hover:text-ink'
              }`}
            >
              Mis viajes ({asPassenger.length})
            </button>
            {isDriver && (
              <button
                type="button"
                onClick={() => setTab('driver')}
                className={`h-11 rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  tab === 'driver' ? 'bg-surface text-ink shadow-sm border border-line' : 'text-muted hover:text-ink'
                }`}
              >
                <span>Solicitudes</span>
                {pendingDriverCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-brand text-white text-xs font-bold">
                    {pendingDriverCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Cuerpo */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {tab === 'new' && (
            <form onSubmit={handleCreateRide} className="space-y-4">
              {/* Modalidad: Reserva de asiento vs Carrera expreso */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRequestType('ASIENTO');
                    if (targetDriver?.baseFare) setFare(String(targetDriver.baseFare));
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    requestType === 'ASIENTO'
                      ? 'bg-brand/10 border-brand text-ink'
                      : 'bg-surface border-line text-muted'
                  }`}
                >
                  <div className="text-sm font-bold text-ink">Reservar asiento</div>
                  <div className="text-xs text-muted mt-0.5">
                    Pasaje colectivo {targetDriver?.baseFare ? `(S/ ${targetDriver.baseFare})` : ''}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRequestType('CARRERA_EXPRESO');
                    if (targetDriver?.expressFare) setFare(String(targetDriver.expressFare));
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    requestType === 'CARRERA_EXPRESO'
                      ? 'bg-brand/10 border-brand text-ink'
                      : 'bg-surface border-line text-muted'
                  }`}
                >
                  <div className="text-sm font-bold text-ink">Carrera expreso</div>
                  <div className="text-xs text-muted mt-0.5">
                    Servicio rápido / personal {targetDriver?.expressFare ? `(S/ ${targetDriver.expressFare})` : ''}
                  </div>
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Punto de recojo</label>
                <div className="relative">
                  <MapPin className="w-5 h-5 text-brand absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="Ej. Puerta principal UNAB"
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Destino</label>
                <div className="relative">
                  <Navigation className="w-5 h-5 text-amberway absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="Ej. Plaza de Armas / Supe"
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-ink">Tu oferta (S/)</label>
                  <input
                    type="number"
                    step="0.50"
                    min="0.50"
                    value={fare}
                    onChange={(e) => setFare(e.target.value)}
                    className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line font-mono text-base text-ink"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-ink">Asientos</label>
                  <select
                    value={seatsRequested}
                    onChange={(e) => setSeatsRequested(Number(e.target.value))}
                    className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line text-base text-ink"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'asiento' : 'asientos'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Extras: Mascotas / Cajas */}
              <div className="grid grid-cols-2 gap-2">
                <label className="px-3.5 py-3 rounded-xl bg-subtle/50 border border-line flex items-center justify-between text-xs font-semibold text-ink cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <PawPrint className="w-4 h-4 text-brand" />
                    Llevo mascota
                  </span>
                  <input
                    type="checkbox"
                    checked={hasPets}
                    onChange={(e) => setHasPets(e.target.checked)}
                    className="w-4 h-4 accent-[#0D7A5F]"
                  />
                </label>
                <label className="px-3.5 py-3 rounded-xl bg-subtle/50 border border-line flex items-center justify-between text-xs font-semibold text-ink cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-amberway" />
                    Cajas / bultos
                  </span>
                  <input
                    type="checkbox"
                    checked={hasCargo}
                    onChange={(e) => setHasCargo(e.target.checked)}
                    className="w-4 h-4 accent-[#0D7A5F]"
                  />
                </label>
              </div>

              <input
                type="text"
                maxLength={180}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Nota opcional (ej. salgo con 2 cajas pequeñas, pago con Yape)"
                className="w-full h-11 px-4 rounded-xl bg-subtle/60 border border-line text-sm text-ink"
              />

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors disabled:opacity-60"
              >
                {submitting
                  ? 'Enviando notificación…'
                  : targetDriver
                  ? `Enviar a ${targetDriver.driverName}`
                  : 'Publicar solicitud con PIN seguro'}
              </button>
            </form>
          )}

          {tab === 'passenger' && (
            <div className="space-y-3">
              {asPassenger.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted">
                  Aún no tienes reservas o solicitudes de viaje.
                </div>
              ) : (
                asPassenger.map((ride) => (
                  <div
                    key={ride.id}
                    className="p-4 rounded-2xl bg-subtle/50 border border-line space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-base font-bold text-ink">
                          {ride.origin} → {ride.destination}
                        </div>
                        <div className="text-xs text-muted mt-0.5">
                          {ride.request_type === 'ASIENTO' ? 'Reserva asiento' : 'Expreso'} · {ride.seats_requested} asiento(s) · S/{' '}
                          {Number(ride.driver_fare || ride.proposed_fare).toFixed(2)}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                          ride.status === 'ACEPTADO'
                            ? 'bg-brand text-white'
                            : ride.status === 'CONTRAOFERTA'
                            ? 'bg-amberway/20 text-amberway'
                            : 'bg-surface border border-line text-muted'
                        }`}
                      >
                        {ride.status}
                      </span>
                    </div>

                    {ride.driver_reply && (
                      <div className="p-3 rounded-xl bg-brand/5 border border-brand/30 text-sm text-ink">
                        <span className="text-xs font-bold text-brand block">
                          Respuesta de {ride.driver_name || 'Conductor'}:
                        </span>
                        &ldquo;{ride.driver_reply}&rdquo;
                      </div>
                    )}

                    <div className="p-3 rounded-xl bg-surface border border-line flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm font-medium text-ink">
                        <ShieldCheck className="w-5 h-5 text-brand" />
                        <span>PIN de abordaje</span>
                      </div>
                      <span className="font-mono text-xl font-extrabold tracking-widest text-brand">
                        {ride.security_pin}
                      </span>
                    </div>

                    <div className="flex gap-2">
                      {ride.driver_id && onOpenDirectChat && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenDirectChat({
                              userId: ride.driver_id,
                              userName: ride.driver_name || 'Conductor',
                            });
                          }}
                          className="flex-1 h-10 rounded-xl bg-brand text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <MessageSquare className="w-4 h-4" />
                          Chat con conductor
                        </button>
                      )}
                      {ride.status === 'PENDIENTE' && (
                        <button
                          type="button"
                          onClick={() => handleCancelRide(ride.id)}
                          className="h-10 px-4 rounded-xl border border-line bg-surface text-xs font-semibold text-red-600 flex items-center gap-1.5"
                        >
                          <Trash2 className="w-4 h-4" />
                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'driver' && isDriver && (
            <div className="space-y-3">
              {asDriver.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted">
                  No tienes solicitudes pendientes en {activeProvince.name}.
                </div>
              ) : (
                asDriver.map((ride) => (
                  <div
                    key={ride.id}
                    className="p-4 rounded-2xl bg-surface border border-line space-y-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-base font-bold text-ink">
                          {ride.passenger_name} · {ride.seats_requested} asiento(s)
                        </div>
                        <div className="text-sm text-ink mt-0.5">
                          {ride.origin} → {ride.destination}
                        </div>
                        <div className="text-xs text-muted mt-1 flex flex-wrap gap-2">
                          <span className="font-mono font-bold text-brand">
                            Oferta: S/ {Number(ride.proposed_fare).toFixed(2)}
                          </span>
                          {ride.has_pets && <span>· Con mascota</span>}
                          {ride.has_cargo && <span>· Con cajas/bultos</span>}
                        </div>
                        {ride.notes && (
                          <div className="text-xs text-muted mt-1 italic">&ldquo;{ride.notes}&rdquo;</div>
                        )}
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-amberway/15 text-amberway text-xs font-bold shrink-0">
                        {ride.status}
                      </span>
                    </div>

                    {/* Respuestas rápidas preestablecidas del conductor */}
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_DRIVER_REPLIES.map((reply) => (
                        <button
                          key={reply}
                          type="button"
                          onClick={() => handleDriverRespond(ride.id, 'ACEPTADO', reply)}
                          className="h-8 px-3 rounded-full bg-subtle hover:bg-brand/10 border border-line text-xs font-semibold text-ink"
                        >
                          {reply}
                        </button>
                      ))}
                    </div>

                    {/* Aceptar / Contraofertar / Chat directo */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleDriverRespond(ride.id, 'ACEPTADO', 'Aceptado, voy en camino')}
                        className="h-10 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-4 h-4" />
                        Aceptar S/ {Number(ride.proposed_fare).toFixed(2)}
                      </button>
                      {onOpenDirectChat && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenDirectChat({
                              userId: ride.passenger_id,
                              userName: ride.passenger_name,
                            });
                          }}
                          className="h-10 rounded-xl bg-subtle border border-line text-ink text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <MessageSquare className="w-4 h-4 text-brand" />
                          Chat interno
                        </button>
                      )}
                    </div>

                    {/* Contraoferta rápida */}
                    <div className="flex gap-2">
                      <input
                        type="number"
                        step="0.50"
                        min="1"
                        value={counterPrices[ride.id] || ''}
                        onChange={(e) =>
                          setCounterPrices((prev) => ({ ...prev, [ride.id]: e.target.value }))
                        }
                        placeholder="Contraoferta S/ (opcional)"
                        className="flex-1 h-10 px-3 rounded-xl bg-subtle/60 border border-line font-mono text-sm text-ink"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleDriverRespond(
                            ride.id,
                            'CONTRAOFERTA',
                            `Propongo S/ ${counterPrices[ride.id] || ride.proposed_fare} por el servicio`
                          )
                        }
                        className="h-10 px-3.5 rounded-xl bg-amberway text-white text-xs font-semibold shrink-0"
                      >
                        Contraofertar
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
