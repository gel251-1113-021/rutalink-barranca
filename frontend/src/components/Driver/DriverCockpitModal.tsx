'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Car,
  Users,
  Volume2,
  Sliders,
  CheckCircle2,
  Radio,
  Package,
} from 'lucide-react';
import RealisticVehicleSVG from '../Branding/RealisticVehicleSVG';

interface Seat {
  id: string;
  label: string;
  type: 'driver' | 'passenger';
  status: 'occupied' | 'free';
  x: number;
  y: number;
}

interface DriverCockpitModalProps {
  isOpen: boolean;
  onClose: () => void;
  driverName?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  vehicleType?: string;
  vehicleId?: string;
  initialSeats?: Seat[];
  hasRegisteredVehicle?: boolean;
  onOpenDesigner?: () => void;
  onUpdateStatus?: (status: string, note: string) => void;
  onUpdateSeats?: (layout: Seat[]) => void;
  onSendMessage?: (msg: string) => void;
}

const buildSeatsForType = (type?: string): Seat[] => {
  const norm = (type || 'SEDAN').toUpperCase();
  if (norm.includes('MOTO')) {
    return [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 50, y: 20 },
      { id: 'p1', label: 'Asiento 1', type: 'passenger', status: 'free', x: 25, y: 70 },
      { id: 'p2', label: 'Asiento 2', type: 'passenger', status: 'free', x: 50, y: 70 },
      { id: 'p3', label: 'Asiento 3', type: 'passenger', status: 'free', x: 75, y: 70 },
    ];
  }
  if (norm.includes('MINIVAN')) {
    return [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 18 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 18 },
      { id: 'p2', label: 'Fila 2 · Izq', type: 'passenger', status: 'free', x: 25, y: 48 },
      { id: 'p3', label: 'Fila 2 · Der', type: 'passenger', status: 'free', x: 75, y: 48 },
      { id: 'p4', label: 'Fila 3 · Izq', type: 'passenger', status: 'free', x: 20, y: 78 },
      { id: 'p5', label: 'Fila 3 · Cen', type: 'passenger', status: 'free', x: 50, y: 78 },
      { id: 'p6', label: 'Fila 3 · Der', type: 'passenger', status: 'free', x: 80, y: 78 },
    ];
  }
  if (norm.includes('COMBI')) {
    const seats: Seat[] = [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 12 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 12 },
    ];
    for (let i = 1; i <= 12; i++) {
      seats.push({
        id: `c${i}`,
        label: `Asiento ${i}`,
        type: 'passenger',
        status: 'free',
        x: ((i - 1) % 3) * 30 + 20,
        y: Math.floor((i - 1) / 3) * 20 + 30,
      });
    }
    return seats;
  }
  return [
    { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 24 },
    { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 24 },
    { id: 'p1', label: 'Atrás Izq', type: 'passenger', status: 'free', x: 20, y: 70 },
    { id: 'p2', label: 'Atrás Cen', type: 'passenger', status: 'free', x: 50, y: 70 },
    { id: 'p3', label: 'Atrás Der', type: 'passenger', status: 'free', x: 80, y: 70 },
  ];
};

const OPERATIONAL_STATES = [
  { id: 'DISPONIBLE', label: 'Disponible' },
  { id: 'EN_RUTA', label: 'En ruta' },
  { id: 'LLENO', label: 'Unidad llena' },
  { id: 'FUERA_SERVICIO', label: 'En pausa' },
];

export default function DriverCockpitModal({
  isOpen,
  onClose,
  driverName = 'Conductor',
  vehiclePlate = 'Sin placa',
  vehicleModel = 'Unidad estándar',
  vehicleType = 'SEDAN',
  initialSeats,
  onOpenDesigner,
  onUpdateStatus,
  onUpdateSeats,
}: DriverCockpitModalProps) {
  const [seats, setSeats] = useState<Seat[]>(() =>
    initialSeats && initialSeats.length > 0 ? initialSeats : buildSeatsForType(vehicleType)
  );
  const [status, setStatus] = useState('DISPONIBLE');
  const [cargoLevel, setCargoLevel] = useState<'VACIO' | 'MEDIO' | 'LLENO'>('VACIO');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (initialSeats && initialSeats.length > 0) {
      setSeats(initialSeats);
    } else {
      setSeats(buildSeatsForType(vehicleType));
    }
  }, [initialSeats, vehicleType]);

  if (!isOpen) return null;

  const passengerSeats = seats.filter((s) => s.type === 'passenger');
  const freeSeatsCount = passengerSeats.filter((s) => s.status === 'free').length;

  const notify = (text: string) => {
    setToast(text);
    setTimeout(() => setToast(null), 2200);
    if (voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'es-PE';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    }
  };

  const toggleSeat = (seatId: string) => {
    const updated: Seat[] = seats.map((s) => {
      if (s.id !== seatId || s.type === 'driver') return s;
      const nextStatus: 'free' | 'occupied' = s.status === 'free' ? 'occupied' : 'free';
      return { ...s, status: nextStatus };
    });
    setSeats(updated);
    onUpdateSeats?.(updated);
  };

  const handleStatusChange = (nextStatus: string) => {
    setStatus(nextStatus);
    onUpdateStatus?.(nextStatus, `${freeSeatsCount} asientos libres · Maletera ${cargoLevel}`);
    notify(`Estado actualizado: ${nextStatus.replace('_', ' ')}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-5 border-b border-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
              <Car className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-ink truncate">
                Cabina en vivo · {vehiclePlate}
              </h2>
              <p className="text-sm text-muted truncate">
                {driverName} · {vehicleModel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenDesigner && (
              <button
                type="button"
                onClick={onOpenDesigner}
                className="h-11 px-3.5 rounded-xl border border-line bg-subtle hover:bg-canvas text-sm font-semibold text-ink flex items-center gap-1.5"
              >
                <Sliders className="w-4 h-4" />
                <span className="hidden sm:inline">Configurar</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar cabina"
              className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Contenido */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {toast && (
            <div className="p-3.5 rounded-xl bg-brand/10 border border-brand/30 text-brand text-sm font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{toast}</span>
            </div>
          )}

          {/* Resumen rápido */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-subtle/60 border border-line">
              <div className="text-xs font-medium text-muted">Asientos libres</div>
              <div className="text-2xl font-bold text-brand mt-1">
                {freeSeatsCount} / {passengerSeats.length}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-subtle/60 border border-line">
              <div className="text-xs font-medium text-muted">Estado</div>
              <div className="text-base font-bold text-ink mt-1.5 truncate">
                {status.replace('_', ' ')}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-subtle/60 border border-line flex flex-col justify-between">
              <div className="text-xs font-medium text-muted">Lectura por voz</div>
              <button
                type="button"
                onClick={() => setVoiceEnabled(!voiceEnabled)}
                className={`mt-1 h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 border ${
                  voiceEnabled
                    ? 'bg-brand text-white border-brand'
                    : 'bg-surface text-muted border-line'
                }`}
              >
                <Volume2 className="w-4 h-4" />
                {voiceEnabled ? 'Activa' : 'Silencio'}
              </button>
            </div>
          </div>

          {/* Estado operativo (botones grandes táctiles) */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
              <Radio className="w-4 h-4 text-brand" />
              Estado operativo
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {OPERATIONAL_STATES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleStatusChange(st.id)}
                  className={`h-12 px-3 rounded-xl border text-sm font-semibold transition-colors ${
                    status === st.id
                      ? 'bg-brand text-white border-brand'
                      : 'bg-surface text-ink border-line hover:bg-subtle'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Plano táctil de asientos + vista del vehículo */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                <Users className="w-4 h-4 text-brand" />
                Toca cada asiento para actualizar
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {passengerSeats.map((seat) => {
                  const isFree = seat.status === 'free';
                  return (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() => toggleSeat(seat.id)}
                      className={`h-14 px-3.5 rounded-xl border-2 text-left flex items-center justify-between transition-colors ${
                        isFree
                          ? 'bg-brand/10 border-brand text-ink'
                          : 'bg-subtle border-line text-muted'
                      }`}
                    >
                      <span className="text-sm font-semibold truncate">{seat.label}</span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                          isFree ? 'bg-brand text-white' : 'bg-line text-ink'
                        }`}
                      >
                        {isFree ? 'Libre' : 'Ocupado'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-subtle/50 border border-line flex flex-col items-center justify-center space-y-3">
              <div className="w-full max-w-[220px]">
                <RealisticVehicleSVG
                  category={vehicleType}
                  seats={seats}
                  interactive={true}
                  plate={vehiclePlate}
                  onToggleSeat={toggleSeat}
                />
              </div>
              <p className="text-xs text-muted text-center">
                Los pasajeros cercanos ven estos cambios en tiempo real.
              </p>
            </div>
          </div>

          {/* Nivel de maletera / carga */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
              <Package className="w-4 h-4 text-amberway" />
              Espacio en maletera / parrilla
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {(['VACIO', 'MEDIO', 'LLENO'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setCargoLevel(lvl)}
                  className={`h-11 rounded-xl border text-sm font-semibold transition-colors ${
                    cargoLevel === lvl
                      ? 'bg-amberway text-white border-amberway'
                      : 'bg-surface text-ink border-line hover:bg-subtle'
                  }`}
                >
                  {lvl === 'VACIO' ? 'Libre' : lvl === 'MEDIO' ? 'A mitad' : 'Llena'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
