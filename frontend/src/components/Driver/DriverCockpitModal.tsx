'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Car,
  Sliders,
  Send,
  Banknote,
  CheckCircle2,
  Ban,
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
  { id: 'LLENO' as const, label: 'Lleno' },
  { id: 'FUERA_SERVICIO' as const, label: 'En pausa' },
];

const QUICK_DRIVER_NOTES = [
  'Saliendo ahora',
  'Rumbo a la UNAB',
  'Rumbo a Supe',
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

  const [viewTab, setViewTab] = useState<'cabin' | 'settings'>('cabin');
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

  const commitSeats = (updated: Seat[]) => {
    setSeats(updated);
    onUpdateSeats?.(updated);
    const freeNow = updated.filter((s) => s.type === 'passenger' && s.status === 'free').length;
    if (freeNow === 0 && passengerSeats.length > 0 && status !== 'LLENO') {
      setStatus('LLENO');
      onUpdateStatus?.('LLENO', statusNote);
    } else if (freeNow > 0 && status === 'LLENO') {
      setStatus('DISPONIBLE');
      onUpdateStatus?.('DISPONIBLE', statusNote);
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
      targetStatus === 'free' ? 'Todos los asientos libres' : 'Unidad marcada llena',
      'Actualizado en vivo en el mapa.'
    );
  };

  const handleStatusChange = (nextStatus: 'DISPONIBLE' | 'EN_RUTA' | 'LLENO' | 'FUERA_SERVICIO') => {
    setStatus(nextStatus);
    onUpdateStatus?.(nextStatus, statusNote);
    toast.success('Estado en vivo', `Tu unidad figura como ${nextStatus.replace('_', ' ')}.`);
  };

  const handlePublishNote = (noteText: string) => {
    const clean = noteText.trim();
    setStatusNote(clean);
    onUpdateStatus?.(status, clean);
    toast.success('Aviso actualizado', clean || 'Aviso limpiado.');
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
        toast.success('Tarifas guardadas', `Pasaje S/ ${baseFare} · Expreso S/ ${expressFare}.`);
        onFaresSaved?.();
      } else {
        toast.error('No se pudieron guardar las tarifas', 'Revisa los montos.');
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
        className="w-full sm:max-w-md bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera limpia */}
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {photoUrl ? (
              <img src={photoUrl} alt={vehiclePlate} className="w-10 h-10 rounded-xl object-cover border border-line shrink-0" />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
                <Car className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-bold text-ink truncate">
                {vehiclePlate} · {freeSeatsCount}/{passengerSeats.length} libres
              </h2>
              <p className="text-xs text-muted truncate">{driverName} · {vehicleModel}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenDesigner && (
              <button
                type="button"
                onClick={onOpenDesigner}
                title="Editar vehículo"
                className="w-10 h-10 rounded-xl border border-line bg-subtle hover:bg-canvas flex items-center justify-center text-ink"
              >
                <Sliders className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar cabina"
              className="w-10 h-10 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Selector simple de 2 pestañas */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle border border-line">
            <button
              type="button"
              onClick={() => setViewTab('cabin')}
              className={`h-9 rounded-lg text-xs font-semibold ${
                viewTab === 'cabin' ? 'bg-surface text-ink shadow-sm border border-line' : 'text-muted'
              }`}
            >
              Cabina interactiva
            </button>
            <button
              type="button"
              onClick={() => setViewTab('settings')}
              className={`h-9 rounded-lg text-xs font-semibold ${
                viewTab === 'settings' ? 'bg-surface text-ink shadow-sm border border-line' : 'text-muted'
              }`}
            >
              Tarifas y aviso
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {viewTab === 'cabin' ? (
            <>
              {/* Vehículo digital interactivo como protagonista absoluto */}
              <div className="p-4 rounded-2xl bg-subtle/50 border border-line flex flex-col items-center space-y-3">
                <div className="text-xs font-semibold text-muted text-center">
                  Toca cualquier asiento para cambiar entre <span className="text-[#0D7A5F] font-bold">Libre</span> y{' '}
                  <span className="text-red-600 font-bold">Ocupado</span> en vivo
                </div>
                <div className="w-full max-w-[230px]">
                  <RealisticVehicleSVG
                    category={resolvedCategory}
                    bodyColor={bodyColor}
                    seats={seats.slice(0, 15)}
                    interactive={true}
                    plate={vehiclePlate}
                    onToggleSeat={toggleSeat}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 w-full pt-1">
                  <button
                    type="button"
                    onClick={() => setAllSeats('free')}
                    className="h-11 rounded-xl bg-[#0D7A5F]/10 border border-[#0D7A5F]/40 text-[#0D7A5F] text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Todos libres
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllSeats('occupied')}
                    className="h-11 rounded-xl bg-red-50 border border-red-300 text-red-700 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Ban className="w-4 h-4" />
                    Unidad llena
                  </button>
                </div>
              </div>

              {/* Estado operativo de 1 toque */}
              <div className="grid grid-cols-4 gap-1.5">
                {OPERATIONAL_STATES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleStatusChange(st.id)}
                    className={`h-10 px-2 rounded-xl border text-xs font-semibold transition-colors ${
                      status === st.id
                        ? 'bg-brand text-white border-brand'
                        : 'bg-surface text-ink border-line hover:bg-subtle'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {/* Aviso rápido en el avatar */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-ink">Aviso visible en tu avatar</div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_DRIVER_NOTES.map((note) => (
                    <button
                      key={note}
                      type="button"
                      onClick={() => handlePublishNote(note)}
                      className="h-8 px-3 rounded-full bg-subtle border border-line text-xs font-semibold text-ink hover:bg-brand/10"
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
                    placeholder="Ej. Saliendo de UNAB hacia Supe · S/ 2.50"
                    className="flex-1 h-10 px-3 rounded-xl bg-subtle/60 border border-line text-sm text-ink"
                  />
                  <button
                    type="submit"
                    className="h-10 px-3.5 rounded-xl bg-brand text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Publicar
                  </button>
                </form>
              </div>

              {/* Tarifas */}
              <form onSubmit={handleSaveFares} className="p-4 rounded-2xl bg-subtle/50 border border-line space-y-3">
                <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                  <Banknote className="w-4 h-4 text-brand" />
                  Tarifas y condiciones
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted mb-1">Pasaje base (S/)</label>
                    <input
                      type="number"
                      step="0.50"
                      min="0.50"
                      value={baseFare}
                      onChange={(e) => setBaseFare(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-surface border border-line font-mono text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted mb-1">Carrera expreso (S/)</label>
                    <input
                      type="number"
                      step="0.50"
                      min="1"
                      value={expressFare}
                      onChange={(e) => setExpressFare(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-surface border border-line font-mono text-sm text-ink"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="px-3 py-2 rounded-xl bg-surface border border-line flex items-center justify-between text-xs font-semibold text-ink cursor-pointer">
                    <span>Acepto mascotas</span>
                    <input
                      type="checkbox"
                      checked={allowsPets}
                      onChange={(e) => setAllowsPets(e.target.checked)}
                      className="w-4 h-4 accent-[#0D7A5F]"
                    />
                  </label>
                  <label className="px-3 py-2 rounded-xl bg-surface border border-line flex items-center justify-between text-xs font-semibold text-ink cursor-pointer">
                    <span>Acepto cajas</span>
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
                  placeholder="Nota de tarifas (opcional)"
                  className="w-full h-10 px-3 rounded-xl bg-surface border border-line text-sm text-ink"
                />
                <button
                  type="submit"
                  disabled={savingFares}
                  className="w-full h-10 rounded-xl bg-ink text-white text-xs font-semibold disabled:opacity-50"
                >
                  {savingFares ? 'Guardando…' : 'Guardar tarifas'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
