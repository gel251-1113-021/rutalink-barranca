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
  Play,
  CheckCircle2,
  XCircle,
  MailCheck,
} from 'lucide-react';
import { useMapStore } from '../../store/useMapStore';
import { supabase } from '../../lib/supabase';
import { toast } from '../../store/useToastStore';
import { getRealtimeSocket } from '../../lib/realtimeClient';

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
  initialOrigin?: string;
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
  initialOrigin,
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
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [busyRideId, setBusyRideId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (isDriver) {
      setTab('driver');
    } else if (initialTab) {
      setTab(initialTab);
    } else if (targetDriver) {
      setTab('new');
    } else {
      setTab('new');
    }
    if (initialOrigin) {
      setOrigin(initialOrigin);
    }
    if (targetDriver) {
      setFare(String(requestType === 'ASIENTO' ? targetDriver.baseFare ?? 3 : targetDriver.expressFare ?? 8));
    }
  }, [isOpen, initialTab, initialOrigin, targetDriver, isDriver, requestType]);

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
    if (!isOpen) return;
    loadRides();
    const sock = getRealtimeSocket();
    if (!sock) return;
    const refresh = () => {
      loadRides();
    };
    sock.on('ride_request_incoming', refresh);
    sock.on('ride_response_received', refresh);
    sock.on('ride_status_updated', refresh);
    return () => {
      sock.off('ride_request_incoming', refresh);
      sock.off('ride_response_received', refresh);
      sock.off('ride_status_updated', refresh);
    };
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
    setBusyRideId(rideId);
    try {
      const res = await fetch(`${API_URL}/api/rides/${encodeURIComponent(rideId)}/cancel`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: isDriver ? 'Cancelado por el conductor' : 'Cancelado por el pasajero' }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.info('Carrera cancelada', 'Se notificó automáticamente a la otra parte.');
        await loadRides();
      } else {
        toast.error('No se pudo cancelar', json.error || 'Intenta nuevamente.');
      }
    } finally {
      setBusyRideId(null);
    }
  };

  const handlePassengerAcceptCounter = async (rideId: string) => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    setBusyRideId(rideId);
    try {
      const res = await fetch(`${API_URL}/api/rides/${encodeURIComponent(rideId)}/passenger-accept`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('Contraoferta aceptada', 'Comparte tu PIN de 4 dígitos al conductor al abordar.');
        await loadRides();
      } else {
        toast.error('No se pudo aceptar', json.error || 'Intenta nuevamente.');
      }
    } finally {
      setBusyRideId(null);
    }
  };

  const handleStartRideWithPin = async (rideId: string) => {
    const pin = (pinInputs[rideId] || '').trim();
    if (!/^\d{4}$/.test(pin)) {
      toast.error('PIN inválido', 'Ingresa el código de 4 dígitos que te dicte el pasajero.');
      return;
    }
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    setBusyRideId(rideId);
    try {
      const res = await fetch(`${API_URL}/api/rides/${encodeURIComponent(rideId)}/start`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pin }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('¡Carrera iniciada!', 'PIN verificado y constancia enviada a ambos correos.');
        await loadRides();
      } else {
        toast.error('PIN rechazado', json.error || 'Verifica el PIN con el pasajero.');
      }
    } finally {
      setBusyRideId(null);
    }
  };

  const handleCompleteRide = async (rideId: string) => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    setBusyRideId(rideId);
    try {
      const res = await fetch(`${API_URL}/api/rides/${encodeURIComponent(rideId)}/complete`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('Carrera finalizada', 'Enviamos el comprobante oficial a ambos correos.');
        await loadRides();
      } else {
        toast.error('No se pudo finalizar', json.error || 'Intenta nuevamente.');
      }
    } finally {
      setBusyRideId(null);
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

        {/* Pestañas estrictamente delimitadas por rol */}
        <div className="px-6 pt-4">
          {isDriver ? (
            <div className="px-4 py-2.5 rounded-xl bg-subtle border border-line text-sm font-semibold text-ink flex items-center justify-between">
              <span>Bandeja de solicitudes entrantes (Conductor en servicio)</span>
              {pendingDriverCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-brand text-white text-xs font-bold">
                  {pendingDriverCount}
                </span>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle border border-line">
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
            </div>
          )}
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
                          ride.status === 'COMPLETADO'
                            ? 'bg-emerald-600 text-white'
                            : ride.status === 'EN_CURSO'
                            ? 'bg-blue-600 text-white'
                            : ride.status === 'ACEPTADO'
                            ? 'bg-brand text-white'
                            : ride.status === 'CONTRAOFERTA'
                            ? 'bg-amberway/20 text-amberway'
                            : ride.status === 'CANCELADO' || ride.status === 'RECHAZADO'
                            ? 'bg-red-500/15 text-red-600'
                            : 'bg-surface border border-line text-muted'
                        }`}
                      >
                        {ride.status.replace('_', ' ')}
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

                    {(ride.status === 'PENDIENTE' || ride.status === 'CONTRAOFERTA' || ride.status === 'ACEPTADO' || ride.status === 'EN_CURSO') && (
                      <div className="p-3 rounded-xl bg-surface border border-line flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm font-medium text-ink">
                          <ShieldCheck className="w-5 h-5 text-brand" />
                          <span>PIN de abordaje seguro</span>
                        </div>
                        <span className="font-mono text-xl font-extrabold tracking-widest text-brand">
                          {ride.security_pin}
                        </span>
                      </div>
                    )}

                    {ride.status === 'COMPLETADO' && (
                      <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-700 flex items-center gap-2">
                        <MailCheck className="w-4 h-4 shrink-0" />
                        Viaje finalizado. Comprobante enviado a tu correo electrónico.
                      </div>
                    )}

                    {ride.status === 'CANCELADO' && ride.cancel_reason && (
                      <div className="text-xs text-red-600 font-medium">Motivo: {ride.cancel_reason}</div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {ride.status === 'CONTRAOFERTA' && (
                        <button
                          type="button"
                          disabled={busyRideId === ride.id}
                          onClick={() => handlePassengerAcceptCounter(ride.id)}
                          className="flex-1 h-10 rounded-xl bg-brand text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <Check className="w-4 h-4" />
                          Aceptar S/ {Number(ride.driver_fare || ride.proposed_fare).toFixed(2)}
                        </button>
                      )}
                      {ride.status === 'EN_CURSO' && (
                        <button
                          type="button"
                          disabled={busyRideId === ride.id}
                          onClick={() => handleCompleteRide(ride.id)}
                          className="flex-1 h-10 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Finalizar viaje seguro
                        </button>
                      )}
                      {ride.driver_id && onOpenDirectChat && ['PENDIENTE', 'CONTRAOFERTA', 'ACEPTADO', 'EN_CURSO'].includes(ride.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenDirectChat({
                              userId: ride.driver_id,
                              userName: ride.driver_name || 'Conductor',
                            });
                          }}
                          className="flex-1 h-10 rounded-xl bg-subtle border border-line text-ink text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <MessageSquare className="w-4 h-4 text-brand" />
                          Chat 1-a-1
                        </button>
                      )}
                      {['PENDIENTE', 'CONTRAOFERTA', 'ACEPTADO'].includes(ride.status) && (
                        <button
                          type="button"
                          disabled={busyRideId === ride.id}
                          onClick={() => handleCancelRide(ride.id)}
                          className="h-10 px-4 rounded-xl border border-red-300 bg-red-50 text-xs font-semibold text-red-700 flex items-center gap-1.5 disabled:opacity-50"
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
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                          ride.status === 'COMPLETADO'
                            ? 'bg-emerald-600 text-white'
                            : ride.status === 'EN_CURSO'
                            ? 'bg-blue-600 text-white'
                            : ride.status === 'ACEPTADO'
                            ? 'bg-brand text-white'
                            : ride.status === 'CANCELADO' || ride.status === 'RECHAZADO'
                            ? 'bg-red-500/15 text-red-600'
                            : 'bg-amberway/15 text-amberway'
                        }`}
                      >
                        {ride.status.replace('_', ' ')}
                      </span>
                    </div>

                    {/* Acciones según estado exacto del ciclo 1-a-1 */}
                    {ride.status === 'PENDIENTE' && (
                      <>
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
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => handleDriverRespond(ride.id, 'ACEPTADO', 'Aceptado, voy en camino')}
                            className="h-10 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <Check className="w-4 h-4" />
                            Aceptar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDriverRespond(ride.id, 'RECHAZADO', 'No disponible en este momento')}
                            className="h-10 rounded-xl border border-red-300 bg-red-50 text-red-700 text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <XCircle className="w-4 h-4" />
                            Rechazar
                          </button>
                          {onOpenDirectChat && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenDirectChat({ userId: ride.passenger_id, userName: ride.passenger_name });
                              }}
                              className="h-10 rounded-xl bg-subtle border border-line text-ink text-xs font-semibold flex items-center justify-center gap-1"
                            >
                              <MessageSquare className="w-4 h-4 text-brand" />
                              Chat
                            </button>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            step="0.50"
                            min="1"
                            value={counterPrices[ride.id] || ''}
                            onChange={(e) =>
                              setCounterPrices((prev) => ({ ...prev, [ride.id]: e.target.value }))
                            }
                            placeholder="Contraoferta S/"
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
                      </>
                    )}

                    {ride.status === 'CONTRAOFERTA' && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-xs text-muted">Esperando que el pasajero acepte S/ {Number(ride.driver_fare || ride.proposed_fare).toFixed(2)}…</span>
                        <div className="flex gap-2">
                          {onOpenDirectChat && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenDirectChat({ userId: ride.passenger_id, userName: ride.passenger_name });
                              }}
                              className="h-9 px-3 rounded-xl bg-subtle border border-line text-xs font-semibold text-ink"
                            >
                              Chat
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyRideId === ride.id}
                            onClick={() => handleCancelRide(ride.id)}
                            className="h-9 px-3 rounded-xl border border-red-300 bg-red-50 text-xs font-semibold text-red-700"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}

                    {ride.status === 'ACEPTADO' && (
                      <div className="space-y-2.5 pt-1">
                        <div className="p-3 rounded-xl bg-brand/5 border border-brand/30 space-y-2">
                          <div className="text-xs font-bold text-brand">
                            Inicio seguro: pide el PIN de 4 dígitos al pasajero al abordar
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              value={pinInputs[ride.id] || ''}
                              onChange={(e) =>
                                setPinInputs((prev) => ({ ...prev, [ride.id]: e.target.value.replace(/\D/g, '') }))
                              }
                              placeholder="PIN 4 dígitos"
                              className="w-36 h-10 px-3 rounded-xl bg-surface border border-line font-mono text-base font-bold tracking-widest text-center text-ink"
                            />
                            <button
                              type="button"
                              disabled={busyRideId === ride.id}
                              onClick={() => handleStartRideWithPin(ride.id)}
                              className="flex-1 h-10 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                            >
                              <Play className="w-4 h-4" />
                              Iniciar carrera segura
                            </button>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          {onOpenDirectChat && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenDirectChat({ userId: ride.passenger_id, userName: ride.passenger_name });
                              }}
                              className="flex-1 h-9 rounded-xl bg-subtle border border-line text-xs font-semibold text-ink flex items-center justify-center gap-1.5"
                            >
                              <MessageSquare className="w-4 h-4 text-brand" />
                              Chat 1-a-1
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyRideId === ride.id}
                            onClick={() => handleCancelRide(ride.id)}
                            className="h-9 px-3.5 rounded-xl border border-red-300 bg-red-50 text-xs font-semibold text-red-700 flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}

                    {ride.status === 'EN_CURSO' && (
                      <div className="space-y-2 pt-1">
                        <div className="px-3 py-2 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs font-semibold text-blue-700">
                          Carrera en curso · PIN verificado · Constancia enviada por correo
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busyRideId === ride.id}
                            onClick={() => handleCompleteRide(ride.id)}
                            className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Finalizar y enviar comprobante
                          </button>
                          {onOpenDirectChat && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenDirectChat({ userId: ride.passenger_id, userName: ride.passenger_name });
                              }}
                              className="h-10 px-3.5 rounded-xl bg-subtle border border-line text-xs font-semibold text-ink"
                            >
                              Chat
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {ride.status === 'COMPLETADO' && (
                      <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-700 flex items-center gap-2">
                        <MailCheck className="w-4 h-4 shrink-0" />
                        Carrera finalizada. Comprobante enviado a ambos correos.
                      </div>
                    )}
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
