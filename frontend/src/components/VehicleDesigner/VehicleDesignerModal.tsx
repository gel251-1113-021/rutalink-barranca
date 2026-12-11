'use client';

import React, { useMemo, useRef, useState } from 'react';
import { X, Car, Package, Search, Camera, Palette } from 'lucide-react';
import RealisticVehicleSVG from '../Branding/RealisticVehicleSVG';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { useMapStore } from '../../store/useMapStore';
import { toast } from '../../store/useToastStore';
import {
  VEHICLE_MODELS_CATALOG,
  VehicleModelPreset,
  VehicleSeatDef,
} from '../../lib/vehicles/catalog';

interface VehicleDesignerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

const FILTER_TABS = [
  { id: 'ALL', label: 'Todos (18)' },
  { id: 'MOTOTAXI', label: 'Motos' },
  { id: 'SEDAN', label: 'Autos' },
  { id: 'SUV', label: 'SUV / 4x4' },
  { id: 'MINIVAN', label: 'Miniván' },
  { id: 'BUS', label: 'Combi / Bus' },
] as const;

const BODY_COLORS = [
  { hex: '#FFFFFF', label: 'Blanco' },
  { hex: '#94A3B8', label: 'Plata' },
  { hex: '#1E293B', label: 'Negro' },
  { hex: '#0D7A5F', label: 'Verde' },
  { hex: '#1D4ED8', label: 'Azul' },
  { hex: '#DC2626', label: 'Rojo' },
  { hex: '#D97706', label: 'Ámbar' },
];

export default function VehicleDesignerModal({
  isOpen,
  onClose,
  onSaved,
}: VehicleDesignerModalProps) {
  const { user } = useAuth();
  const activeProvince = useMapStore((s) => s.activeProvince);

  const [filter, setFilter] = useState<string>('ALL');
  const [modelSearch, setModelSearch] = useState('');
  const [selectedPreset, setSelectedPreset] = useState<VehicleModelPreset>(
    VEHICLE_MODELS_CATALOG[2]
  );
  const [seats, setSeats] = useState<VehicleSeatDef[]>(() =>
    VEHICLE_MODELS_CATALOG[2].buildSeats()
  );
  const [plate, setPlate] = useState('');
  const [brandModel, setBrandModel] = useState(VEHICLE_MODELS_CATALOG[2].exampleModel);
  const [bodyColor, setBodyColor] = useState('#0D7A5F');
  const [roofRack, setRoofRack] = useState(false);
  const [maxCargoKg, setMaxCargoKg] = useState(VEHICLE_MODELS_CATALOG[2].maxCargoKg);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return VEHICLE_MODELS_CATALOG.filter((m) => {
      const catMatch =
        filter === 'ALL' ||
        (filter === 'SEDAN' && (m.category === 'SEDAN' || m.category === 'STATION_WAGON')) ||
        (filter === 'BUS' && (m.category === 'COMBI' || m.category === 'BUS')) ||
        m.category === filter;
      if (!catMatch) return false;
      if (!q) return true;
      return `${m.label} ${m.exampleModel} ${m.useCase}`.toLowerCase().includes(q);
    });
  }, [filter, modelSearch]);

  if (!isOpen) return null;

  const handleSelectPreset = (preset: VehicleModelPreset) => {
    setSelectedPreset(preset);
    setSeats(preset.buildSeats());
    setBrandModel(preset.exampleModel);
    setMaxCargoKg(preset.maxCargoKg);
    setRoofRack(preset.defaultRoofRack);
  };

  const handleToggleSeat = (seatId: string) => {
    setSeats((prev) =>
      prev.map((s) => {
        if (s.id !== seatId || s.type === 'driver') return s;
        return { ...s, status: s.status === 'free' ? 'occupied' : 'free' };
      })
    );
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 640;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.72));
          toast.success('Foto cargada', 'Se guardará junto a tu gemelo digital.');
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plate.trim()) {
      toast.error('Falta la placa', 'Ingresa la placa oficial de tu unidad (ej. B1A-789).');
      return;
    }
    if (!user?.id) {
      toast.error('Sesión requerida', 'Inicia sesión para guardar tu vehículo digital.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        owner_id: user.id,
        plate: plate.trim().toUpperCase(),
        brand_model: brandModel.trim() || selectedPreset.exampleModel,
        vehicle_type: selectedPreset.dbType,
        preset_id: selectedPreset.id,
        body_color: bodyColor,
        photo_url: photoDataUrl,
        seat_layout: seats,
        capacity: seats.filter((s) => s.type === 'passenger').length,
        roof_rack: roofRack,
        max_cargo_kg: maxCargoKg,
        ubigeo_prov: activeProvince.ubigeo,
        status: 'DISPONIBLE',
      };

      const { error } = await supabase
        .from('vehicles')
        .upsert(payload, { onConflict: 'plate' });

      if (error) {
        toast.error('No se pudo guardar el vehículo', error.message);
      } else {
        toast.success(
          `Vehículo ${payload.plate} activado`,
          `Gemelo digital registrado en ${activeProvince.name}.`
        );
        onSaved?.();
        onClose();
      }
    } catch (err: any) {
      toast.error('Error al guardar', err?.message || 'Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-5 border-b border-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
              <Car className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">Construye tu Gemelo Digital</h2>
              <p className="text-sm text-muted">
                18 modelos peruanos configurables, modelo propio, color y foto real
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar diseñador"
            className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Buscador + Filtros */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                placeholder="Buscar modelo (Toyota Yaris, Probox, Sprinter, Torito, Bus…)"
                className="w-full h-11 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-sm text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {FILTER_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id)}
                  className={`h-9 px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
                    filter === t.id
                      ? 'bg-brand text-white border-brand'
                      : 'bg-subtle text-ink border-line hover:bg-canvas'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grid de 18 modelos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
            {filteredModels.map((preset) => {
              const active = selectedPreset.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`text-left p-3 rounded-xl border transition-colors ${
                    active
                      ? 'bg-brand/10 border-brand text-ink'
                      : 'bg-surface border-line hover:bg-subtle'
                  }`}
                >
                  <div className="text-sm font-bold text-ink">{preset.label}</div>
                  <div className="text-xs text-muted mt-0.5 line-clamp-1">{preset.exampleModel}</div>
                  <div className="mt-1.5 flex items-center gap-2 font-mono text-xs text-brand font-semibold">
                    <span>{preset.passengers} asientos</span>
                    <span>·</span>
                    <span>{preset.maxCargoKg} kg</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Gemelo Digital Interactivo + Formulario a la medida */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start pt-3 border-t border-line">
            <div className="p-4 rounded-2xl bg-subtle/50 border border-line space-y-4">
              <div className="w-full max-w-[210px] mx-auto">
                <RealisticVehicleSVG
                  category={selectedPreset.category}
                  plate={plate || 'TU-PLACA'}
                  bodyColor={bodyColor}
                  interactive={true}
                  seats={seats.slice(0, 15)}
                  onToggleSeat={handleToggleSeat}
                />
              </div>
              <p className="text-xs text-muted text-center">
                Toca los asientos en el gemelo digital para marcar disponibilidad inicial.
              </p>

              {/* Selector de color de carrocería */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-brand" />
                  Color de carrocería
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {BODY_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.label}
                      onClick={() => setBodyColor(c.hex)}
                      className={`w-8 h-8 rounded-full border-2 transition-transform ${
                        bodyColor === c.hex ? 'border-brand scale-110 ring-2 ring-brand/30' : 'border-line'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>

              {/* Foto real del vehículo */}
              <div className="space-y-2">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="w-full h-11 rounded-xl bg-surface hover:bg-canvas border border-dashed border-line text-sm font-semibold text-ink flex items-center justify-center gap-2"
                >
                  <Camera className="w-4 h-4 text-brand" />
                  {photoDataUrl ? 'Cambiar foto real del vehículo' : 'Subir o tomar foto real'}
                </button>
                {photoDataUrl && (
                  <img
                    src={photoDataUrl}
                    alt="Foto de tu vehículo"
                    className="w-full h-32 object-cover rounded-xl border border-line"
                  />
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Placa oficial</label>
                <input
                  type="text"
                  required
                  value={plate}
                  onChange={(e) => setPlate(e.target.value.toUpperCase())}
                  placeholder="Ej. B1A-789"
                  className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line font-mono text-base uppercase text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">
                  Marca y modelo (elige o escribe el tuyo)
                </label>
                <input
                  type="text"
                  required
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                  placeholder="Ej. Toyota Yaris 2024 o modelo propio"
                  className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-amberway" />
                  Capacidad de carga / maletera (kg)
                </label>
                <input
                  type="number"
                  min={10}
                  max={1500}
                  value={maxCargoKg}
                  onChange={(e) => setMaxCargoKg(Number(e.target.value))}
                  className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line font-mono text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>

              <label className="flex items-center justify-between px-4 py-3 rounded-xl bg-subtle/50 border border-line cursor-pointer">
                <span className="text-sm font-medium text-ink">Cuenta con parrilla / tolva de carga</span>
                <input
                  type="checkbox"
                  checked={roofRack}
                  onChange={(e) => setRoofRack(e.target.checked)}
                  className="w-5 h-5 accent-[#0D7A5F]"
                />
              </label>

              <button
                type="submit"
                disabled={saving}
                className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors disabled:opacity-60"
              >
                {saving ? 'Guardando gemelo digital…' : 'Guardar y activar mi vehículo'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
