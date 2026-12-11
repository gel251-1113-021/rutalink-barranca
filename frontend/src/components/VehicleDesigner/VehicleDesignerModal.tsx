'use client';

import React, { useMemo, useState } from 'react';
import { X, Car, CheckCircle2, AlertCircle, Package } from 'lucide-react';
import RealisticVehicleSVG from '../Branding/RealisticVehicleSVG';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { useMapStore } from '../../store/useMapStore';
import {
  VEHICLE_MODELS_CATALOG,
  VehicleModelPreset,
} from '../../lib/vehicles/catalog';

interface VehicleDesignerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

const FILTER_TABS = [
  { id: 'ALL', label: 'Todos (12)' },
  { id: 'MOTOTAXI', label: 'Mototaxi' },
  { id: 'SEDAN', label: 'Autos' },
  { id: 'SUV', label: 'SUV / 4x4' },
  { id: 'MINIVAN', label: 'Miniván' },
  { id: 'BUS', label: 'Combi / Bus' },
] as const;

export default function VehicleDesignerModal({
  isOpen,
  onClose,
  onSaved,
}: VehicleDesignerModalProps) {
  const { user } = useAuth();
  const activeProvince = useMapStore((s) => s.activeProvince);

  const [filter, setFilter] = useState<string>('ALL');
  const [selectedPreset, setSelectedPreset] = useState<VehicleModelPreset>(
    VEHICLE_MODELS_CATALOG[2] // Sedán Colectivo por defecto
  );
  const [plate, setPlate] = useState('');
  const [brandModel, setBrandModel] = useState(VEHICLE_MODELS_CATALOG[2].exampleModel);
  const [roofRack, setRoofRack] = useState(false);
  const [maxCargoKg, setMaxCargoKg] = useState(VEHICLE_MODELS_CATALOG[2].maxCargoKg);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredModels = useMemo(() => {
    if (filter === 'ALL') return VEHICLE_MODELS_CATALOG;
    if (filter === 'SEDAN') {
      return VEHICLE_MODELS_CATALOG.filter(
        (m) => m.category === 'SEDAN' || m.category === 'STATION_WAGON'
      );
    }
    if (filter === 'BUS') {
      return VEHICLE_MODELS_CATALOG.filter(
        (m) => m.category === 'COMBI' || m.category === 'BUS'
      );
    }
    return VEHICLE_MODELS_CATALOG.filter((m) => m.category === filter);
  }, [filter]);

  if (!isOpen) return null;

  const handleSelectPreset = (preset: VehicleModelPreset) => {
    setSelectedPreset(preset);
    setBrandModel(preset.exampleModel);
    setMaxCargoKg(preset.maxCargoKg);
    setRoofRack(preset.defaultRoofRack);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!plate.trim()) {
      setFeedback({ type: 'err', text: 'Ingresa la placa oficial de tu vehículo (ej. B1A-789).' });
      return;
    }
    if (!user?.id) {
      setFeedback({ type: 'err', text: 'Debes iniciar sesión para registrar tu vehículo.' });
      return;
    }

    setSaving(true);
    try {
      const seatLayout = selectedPreset.buildSeats();
      const payload = {
        owner_id: user.id,
        plate: plate.trim().toUpperCase(),
        brand_model: brandModel.trim() || selectedPreset.exampleModel,
        vehicle_type: selectedPreset.dbType,
        seat_layout: seatLayout,
        capacity: selectedPreset.passengers,
        roof_rack: roofRack,
        max_cargo_kg: maxCargoKg,
        ubigeo_prov: activeProvince.ubigeo,
        status: 'DISPONIBLE',
      };

      const { error } = await supabase
        .from('vehicles')
        .upsert(payload, { onConflict: 'plate' });

      if (error) {
        setFeedback({ type: 'err', text: error.message });
      } else {
        setFeedback({
          type: 'ok',
          text: `Unidad ${payload.plate} (${selectedPreset.label}) registrada en ${activeProvince.name}.`,
        });
        onSaved?.();
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'No se pudo guardar el vehículo.' });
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
              <h2 className="text-lg font-bold text-ink">Catálogo de Vehículos Digitales</h2>
              <p className="text-sm text-muted">
                12 modelos reales del parque automotor peruano con cabina interactiva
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
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
                feedback.type === 'ok'
                  ? 'bg-brand/10 border-brand/30 text-brand'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Filtros de categoría */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {FILTER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`h-10 px-4 rounded-xl border text-sm font-semibold whitespace-nowrap transition-colors ${
                  filter === t.id
                    ? 'bg-brand text-white border-brand'
                    : 'bg-subtle text-ink border-line hover:bg-canvas'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Grid de 12 modelos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredModels.map((preset) => {
              const active = selectedPreset.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`text-left p-3.5 rounded-xl border transition-colors ${
                    active
                      ? 'bg-brand/10 border-brand text-ink'
                      : 'bg-surface border-line hover:bg-subtle'
                  }`}
                >
                  <div className="text-sm font-bold text-ink">{preset.label}</div>
                  <div className="text-xs text-muted mt-1">{preset.useCase}</div>
                  <div className="mt-2 flex items-center gap-2 font-mono text-xs text-brand font-semibold">
                    <span>{preset.passengers} asientos</span>
                    <span>·</span>
                    <span>{preset.maxCargoKg} kg</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Vista previa SVG + datos de la unidad */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center pt-2 border-t border-line">
            <div className="p-5 rounded-2xl bg-subtle/50 border border-line flex flex-col items-center justify-center">
              <div className="w-full max-w-[210px]">
                <RealisticVehicleSVG
                  category={selectedPreset.category}
                  plate={plate || 'B1A-789'}
                  seats={selectedPreset.buildSeats().slice(0, 15)}
                />
              </div>
              <div className="mt-3 text-sm font-bold text-ink text-center">
                {selectedPreset.label}
              </div>
              <div className="text-xs text-muted mt-0.5 text-center">
                {selectedPreset.passengers} pasajeros · Máx. {maxCargoKg} kg de carga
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
                <label className="block text-sm font-semibold text-ink">Marca y modelo exacto</label>
                <input
                  type="text"
                  required
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                  placeholder="Ej. Toyota Yaris 2024"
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
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors disabled:opacity-60"
          >
            {saving ? 'Guardando unidad…' : 'Guardar y activar mi vehículo'}
          </button>
        </form>
      </div>
    </div>
  );
}
