'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Car,
  Users,
  Volume2,
  Sliders,
  Radio,
  Package,
  MessageSquare,
  Send,
  RefreshCw,
  Banknote,
} from 'lucide-react';
import RealisticVehicleSVG from '../Branding/RealisticVehicleSVG';
import { getVehiclePresetById } from '../../lib/vehicles/catalog';
import { toast } from '../../store/useToastStore';
import { supabase } from '../../lib/supabase';
import { useMapStore } from '../../store/useMapStore';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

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
  presetId?: string;
  bodyColor?: string;
  photoUrl?: string;
  vehicleId?: string;
  initialStatus?: string;
  initialStatusNote?: string;
  initialSeats?: Seat[];
  initialBaseFare?: number;
  initialExpressFare?: number;
  initialAllowsPets?: boolean;
  initialAllowsCargo?: boolean;
  initialFareNotes?: string;
  hasRegisteredVehicle?: boolean;
  onOpenDesigner?: () => void;
  onUpdateStatus?: (status: 'DISPONIBLE' | 'EN_RUTA' | 'LLENO' | 'FUERA_SERVICIO', note: string, cargoStatus?: string) => void;
  onUpdateSeats?: (layout: Seat[]) => void;
  onFaresSaved?: () => void;
}

const OPERATIONAL_STATES = [
  { id: 'DISPONIBLE' as const, label: 'Disponible' },
  { id: 'EN_RUTA' as const, label: 'En ruta' },
  { id: 'LLENO' as const, label: 'Unidad llena' },
  { id: 'FUERA_SERVICIO' as const, label: 'En pausa' },
];

const QUICK_DRIVER_NOTES = [
  'Saliendo ahora',
  'Faltan 2 pasajeros',
  'Rumbo a la UNAB',
  'Acepto Yape / Plin',
];

export default function DriverCockpitModal({
  isOpen,
  onClose,
  driverName = 'Conductor',
  vehiclePlate = 'Sin placa',
  vehicleModel = 'Unidad configurada',
  vehicleType = 'SEDAN',
  presetId,
  bodyColor = '#0D7A5F',
  photoUrl,
  vehicleId,
  initialStatus = 'DISPONIBLE',
  initialStatusNote = '',
  initialSeats,
  initialBaseFare = 3,
  initialExpressFare = 8,
  initialAllowsPets = true,
  initialAllowsCargo = true,
  initialFareNotes = '',
  onOpenDesigner,
  onUpdateStatus,
  onUpdateSeats,
  onFaresSaved,
}: DriverCockpitModalProps) {
  const activeProvince = useMapStore((s) => s.activeProvince);
  const preset = presetId ? getVehiclePresetById(presetId) : null;
  const resolvedCategory = preset?.category || vehicleType || 'SEDAN';

  const [seats, setSeats] = useState<Seat[]>(() =>
    initialSeats && initialSeats.length > 0
      ? initialSeats
      : preset
      ? preset.buildSeats()
      : []
  );
  const [status, setStatus] = useState<'DISPONIBLE' | 'EN_RUTA' | 'LLENO' | 'FUERA_SERVICIO'>(
    (initialStatus as any) || 'DISPONIBLE'
  );
  const [statusNote, setStatusNote] = useState(initialStatusNote || '');
  const [cargoLevel, setCargoLevel] = useState<'VACIO' | 'MEDIO' | 'LLENO'>('VACIO');
  const [voiceEnabled, setVoiceEnabled] = useState(true);

  // Tarifas configurables por el conductor
  const [baseFare, setBaseFare] = useState(String(initialBaseFare));
  const [expressFare, setExpressFare] = useState(String(initialExpressFare));
  const [allowsPets, setAllowsPets] = useState(initialAllowsPets);
  const [allowsCargo, setAllowsCargo] = useState(initialAllowsCargo);
  const [fareNotes, setFareNotes] = useState(initialFareNotes);
  const [savingFares, setSavingFares] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialSeats && initialSeats.length > 0) {
      setSeats(initialSeats);
    } else if (preset) {
      setSeats(preset.buildSeats());
    }
    if (initialStatus) setStatus(initialStatus as any);
    if (initialStatusNote !== undefined) setStatusNote(initialStatusNote);
    setBaseFare(String(initialBaseFare ?? 3));
    setExpressFare(String(initialExpressFare ?? 8));
    setAllowsPets(initialAllowsPets ?? true);
    setAllowsCargo(initialAllowsCargo ?? true);
    setFareNotes(initialFareNotes || '');
  }, [
    isOpen,
    initialSeats,
    initialStatus,
    initialStatusNote,
    initialBaseFare,
    initialExpressFare,
    initialAllowsPets,
    initialAllowsCargo,
    initialFareNotes,
    preset,
  ]);

  if (!isOpen) return null;

  const passengerSeats = seats.filter((s) => s.type === 'passenger');
  const freeSeatsCount = passengerSeats.filter((s) => s.status === 'free').length;

  const speak = (text: string) => {
    if (voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'es-PE';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    }
  };

  const commitSeats = (updated: Seat[]) => {
    setSeats(updated);
    onUpdateSeats?.(updated);
    const freeNow = updated.filter((s) => s.type === 'passenger' && s.status === 'free').length;
    if (freeNow === 0 && passengerSeats.length > 0 && status !== 'LLENO') {
      setStatus('LLENO');
      onUpdateStatus?.('LLENO', statusNote, cargoLevel);
    } else if (freeNow > 0 && status === 'LLENO') {
      setStatus('DISPONIBLE');
      onUpdateStatus?.('DISPONIBLE', statusNote, cargoLevel);
    }
  };

  const toggleSeat = (seatId: string) => {
    const updated: Seat[] = seats.map((s) => {
      if (s.id !== seatId || s.type === 'driver') return s;
      const nextStatus: 'free' | 'occupied' = s.status === 'free' ? 'occupied' : 'free';
      return { ...s, status: nextStatus };
    });
    commitSeats(updated);
  };

  const setAllSeats = (targetStatus: 'free' | 'occupied') => {
    const updated: Seat[] = seats.map((s) =>
      s.type === 'driver' ? s : { ...s, status: targetStatus }
    );
    commitSeats(updated);
    toast.success(
      targetStatus === 'free' ? 'Cabina vaciada' : 'Unidad marcada llena',
      'Actualizado en vivo para los pasajeros.'
    );
  };

  const handleStatusChange = (nextStatus: 'DISPONIBLE' | 'EN_RUTA' | 'LLENO' | 'FUERA_SERVICIO') => {
    setStatus(nextStatus);
    onUpdateStatus?.(nextStatus, statusNote, cargoLevel);
    toast.success('Estado actualizado', `Tu unidad ahora figura como ${nextStatus.replace('_', ' ')}.`);
    speak(`Estado actualizado a ${nextStatus.replace('_', ' ')}`);
  };

  const handlePublishNote = (noteText: string) => {
    const clean = noteText.trim();
    setStatusNote(clean);
    onUpdateStatus?.(status, clean, cargoLevel);
    toast.success('Aviso publicado en tu avatar', clean || 'Aviso limpiado.');
  };

  const handleSaveFares = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleId) return;
    setSavingFares(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await fetch(`${API_URL}/api/rides/vehicle-fares`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Province-Id': activeProvince.ubigeo,
        },
        body: JSON.stringify({
          vehicleId,
          base_fare: Math.max(0.5, parseFloat(baseFare) || 3),
          express_fare: Math.max(1, parseFloat(expressFare) || 8),
          allows_pets: allowsPets,
          allows_cargo: allowsCargo,
          fare_notes: fareNotes.trim(),
        }),
      });
      if (res.ok) {
        toast.success('Tarifas actualizadas', `Pasaje S/ ${baseFare} · Expreso S/ ${expressFare}.`);
        onFaresSaved?.();
      } else {
        toast.error('No se pudieron guardar las tarifas', 'Revisa los montos e intenta de nuevo.');
      }
    } finally {
      setSavingFares(false);
    }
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
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={vehiclePlate}
                className="w-12 h-12 rounded-xl object-cover border border-line shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
                <Car className="w-5 h-5" />
              </div>
            )}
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
                <span className="hidden sm:inline">Editar gemelo</span>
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
              <div className="text-xs font-medium text-muted">Voz en ruta</div>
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

          {/* Estado operativo diario (1 toque) */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
              <Radio className="w-4 h-4 text-brand" />
              Estado operativo de hoy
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

          {/* Aviso visible en tu avatar para pasajeros */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-brand" />
              Aviso visible en tu avatar (ruta, tarifa o salida)
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_DRIVER_NOTES.map((note) => (
                <button
                  key={note}
                  type="button"
                  onClick={() => handlePublishNote(note)}
                  className="h-9 px-3 rounded-full bg-subtle hover:bg-brand/10 border border-line text-xs font-semibold text-ink"
                >
                  {note}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handlePublishNote(statusNote);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={120}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Ej. Saliendo de Plaza de Armas a la UNAB · S/ 2.00"
                className="flex-1 h-11 px-3.5 rounded-xl bg-subtle/60 border border-line text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              />
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold flex items-center gap-1.5 shrink-0"
              >
                <Send className="w-4 h-4" />
                Publicar
              </button>
            </form>
          </div>

          {/* Plano táctil sincronizado con tu gemelo digital */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                  <Users className="w-4 h-4 text-brand" />
                  Control táctil ({passengerSeats.length} asientos)
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllSeats('free')}
                    className="h-8 px-2.5 rounded-lg bg-brand/10 text-brand text-xs font-bold"
                  >
                    Vaciar
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllSeats('occupied')}
                    className="h-8 px-2.5 rounded-lg bg-subtle border border-line text-ink text-xs font-bold"
                  >
                    Llenar
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {passengerSeats.map((seat) => {
                  const isFree = seat.status === 'free';
                  return (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() => toggleSeat(seat.id)}
                      className={`h-12 px-3 rounded-xl border-2 text-left flex items-center justify-between transition-colors ${
                        isFree
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-[#0D7A5F] text-ink'
                          : 'bg-red-50 dark:bg-red-950/30 border-red-600 text-ink'
                      }`}
                    >
                      <span className="text-xs font-semibold truncate">{seat.label}</span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md text-white ${
                          isFree ? 'bg-[#0D7A5F]' : 'bg-red-600'
                        }`}
                      >
                        {isFree ? 'Libre' : 'Lleno'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  commitSeats(seats);
                  toast.success(
                    'Asientos actualizados en vivo',
                    `${freeSeatsCount} de ${passengerSeats.length} disponibles ahora en el mapa.`
                  );
                }}
                className="w-full h-11 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Actualizar asientos en vivo
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-subtle/50 border border-line flex flex-col items-center justify-center space-y-3">
              <div className="w-full max-w-[220px]">
                <RealisticVehicleSVG
                  category={resolvedCategory}
                  bodyColor={bodyColor}
                  seats={seats.slice(0, 15)}
                  interactive={true}
                  plate={vehiclePlate}
                  onToggleSeat={toggleSeat}
                />
              </div>
              <p className="text-xs text-muted text-center">
                Gemelo digital sincronizado en tiempo real con tu avatar en el mapa.
              </p>
            </div>
          </div>

          {/* Tarifas y condiciones configurables del conductor */}
          <form onSubmit={handleSaveFares} className="p-4 rounded-2xl bg-subtle/50 border border-line space-y-3">
            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
              <Banknote className="w-4 h-4 text-brand" />
              Mis pasajes y condiciones (visible para pasajeros)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">Pasaje por asiento (S/)</label>
                <input
                  type="number"
                  step="0.50"
                  min="0.50"
                  value={baseFare}
                  onChange={(e) => setBaseFare(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-surface border border-line font-mono text-sm text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">Carrera expreso (S/)</label>
                <input
                  type="number"
                  step="0.50"
                  min="1"
                  value={expressFare}
                  onChange={(e) => setExpressFare(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-surface border border-line font-mono text-sm text-ink"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="px-3 py-2.5 rounded-xl bg-surface border border-line flex items-center justify-between text-xs font-semibold text-ink cursor-pointer">
                <span>Acepto mascotas</span>
                <input
                  type="checkbox"
                  checked={allowsPets}
                  onChange={(e) => setAllowsPets(e.target.checked)}
                  className="w-4 h-4 accent-[#0D7A5F]"
                />
              </label>
              <label className="px-3 py-2.5 rounded-xl bg-surface border border-line flex items-center justify-between text-xs font-semibold text-ink cursor-pointer">
                <span>Acepto cajas/bultos</span>
                <input
                  type="checkbox"
                  checked={allowsCargo}
                  onChange={(e) => setAllowsCargo(e.target.checked)}
                  className="w-4 h-4 accent-[#0D7A5F]"
                />
              </label>
            </div>
            <input
              type="text"
              maxLength={140}
              value={fareNotes}
              onChange={(e) => setFareNotes(e.target.value)}
              placeholder="Ej. UNAB S/ 2.00 · Supe S/ 3.00 · Cajas grandes +S/ 2"
              className="w-full h-11 px-3.5 rounded-xl bg-surface border border-line text-sm text-ink"
            />
            <button
              type="submit"
              disabled={savingFares}
              className="w-full h-11 rounded-xl bg-ink hover:opacity-90 text-white text-sm font-semibold disabled:opacity-50"
            >
              {savingFares ? 'Guardando tarifas…' : 'Guardar mis pasajes y condiciones'}
            </button>
          </form>

          {/* Nivel de maletera */}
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
                  onClick={() => {
                    setCargoLevel(lvl);
                    onUpdateStatus?.(status, statusNote, lvl);
                  }}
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
