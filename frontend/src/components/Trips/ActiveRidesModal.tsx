'use client';

import React, { useState } from 'react';
import {
  X,
  Navigation,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import { useMapStore } from '../../store/useMapStore';

interface ActiveRidesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface LocalRideAgreement {
  id: string;
  origin: string;
  destination: string;
  fare: string;
  passengers: number;
  pin: string;
  provinceName: string;
  status: 'SOLICITADO' | 'PACTADO';
  createdAt: string;
}

export default function ActiveRidesModal({ isOpen, onClose }: ActiveRidesModalProps) {
  const activeProvince = useMapStore((s) => s.activeProvince);

  const [tab, setTab] = useState<'new' | 'active'>('new');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [fare, setFare] = useState('5.00');
  const [passengers, setPassengers] = useState(1);
  const [rides, setRides] = useState<LocalRideAgreement[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCreateRide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!origin.trim() || !destination.trim()) return;

    const pin = String(Math.floor(1000 + Math.random() * 9000));
    const newRide: LocalRideAgreement = {
      id: `ride-${Date.now()}`,
      origin: origin.trim(),
      destination: destination.trim(),
      fare: fare.trim() || '5.00',
      passengers,
      pin,
      provinceName: activeProvince.name,
      status: 'SOLICITADO',
      createdAt: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
    };

    setRides((prev) => [newRide, ...prev]);
    setOrigin('');
    setDestination('');
    setFeedback(`Solicitud enviada a conductores en ${activeProvince.name}. PIN de seguridad: ${pin}`);
    setTab('active');
  };

  const handleCancelRide = (id: string) => {
    setRides((prev) => prev.filter((r) => r.id !== id));
    setFeedback('Solicitud cancelada correctamente.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-5 border-b border-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
              <Navigation className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">Carreras y acuerdos</h2>
              <p className="text-sm text-muted">
                Provincia activa: {activeProvince.name} ({activeProvince.ubigeo})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carreras"
            className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Pestañas */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle border border-line">
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`h-11 rounded-lg text-sm font-semibold transition-colors ${
                tab === 'new'
                  ? 'bg-surface text-ink shadow-sm border border-line'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Nueva solicitud
            </button>
            <button
              type="button"
              onClick={() => setTab('active')}
              className={`h-11 rounded-lg text-sm font-semibold transition-colors ${
                tab === 'active'
                  ? 'bg-surface text-ink shadow-sm border border-line'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Activas ({rides.length})
            </button>
          </div>
        </div>

        {/* Cuerpo */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {feedback && (
            <div className="p-3.5 rounded-xl bg-brand/10 border border-brand/30 text-brand text-sm flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{feedback}</span>
            </div>
          )}

          {tab === 'new' && (
            <form onSubmit={handleCreateRide} className="space-y-4">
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
                    placeholder="Ej. Plaza de Armas / Terminal"
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-ink">Tarifa propuesta (S/)</label>
                  <input
                    type="number"
                    step="0.50"
                    min="1"
                    value={fare}
                    onChange={(e) => setFare(e.target.value)}
                    className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line font-mono text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-ink">Pasajeros</label>
                  <select
                    value={passengers}
                    onChange={(e) => setPassengers(Number(e.target.value))}
                    className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'pasajero' : 'pasajeros'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors"
              >
                Publicar solicitud con PIN seguro
              </button>
            </form>
          )}

          {tab === 'active' && (
            <div className="space-y-3">
              {rides.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-base font-semibold text-ink">No tienes carreras activas</p>
                  <p className="text-sm text-muted">
                    Crea una nueva solicitud para pactar tarifa y recibir tu PIN de abordaje seguro.
                  </p>
                </div>
              ) : (
                rides.map((ride) => (
                  <div
                    key={ride.id}
                    className="p-4 rounded-2xl bg-subtle/50 border border-line space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-base font-bold text-ink">
                          {ride.origin} → {ride.destination}
                        </div>
                        <div className="text-sm text-muted mt-0.5">
                          {ride.provinceName} · {ride.passengers} pasajero(s) · S/ {ride.fare}
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-amberway/15 text-amberway text-xs font-bold shrink-0">
                        {ride.status}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-surface border border-line flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm font-medium text-ink">
                        <ShieldCheck className="w-5 h-5 text-brand" />
                        <span>PIN de abordaje</span>
                      </div>
                      <span className="font-mono text-xl font-extrabold tracking-widest text-brand">
                        {ride.pin}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCancelRide(ride.id)}
                      className="w-full h-11 rounded-xl border border-line bg-surface hover:bg-red-50 dark:hover:bg-red-950/30 text-sm font-semibold text-red-600 flex items-center justify-center gap-2 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      Cancelar solicitud
                    </button>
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
