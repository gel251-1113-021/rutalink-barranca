'use client';

import React, { useState } from 'react';
import { X, Car, CheckCircle2, AlertCircle, Package } from 'lucide-react';
import RealisticVehicleSVG from '../Branding/RealisticVehicleSVG';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';

interface VehicleDesignerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

const VEHICLE_CATALOG = [
  { type: 'MOTOTAXI', label: 'Mototaxi Torito', seats: 3, cargoKg: 35, example: 'Bajaj Torito 4T' },
  { type: 'SEDAN', label: 'Auto Sedán / Colectivo', seats: 4, cargoKg: 50, example: 'Toyota Yaris' },
  { type: 'STATION_WAGON', label: 'Station Wagon (Parrilla)', seats: 4, cargoKg: 120, example: 'Toyota Probox' },
  { type: 'MINIVAN', label: 'Miniván Colectivo', seats: 6, cargoKg: 90, example: 'Toyota Avanza' },
  { type: 'COMBI', label: 'Combi Interdistrital', seats: 14, cargoKg: 150, example: 'Toyota HiAce' },
];

export default function VehicleDesignerModal({
  isOpen,
  onClose,
  onSaved,
}: VehicleDesignerModalProps) {
  const { user } = useAuth();

  const [vehicleType, setVehicleType] = useState('SEDAN');
  const [plate, setPlate] = useState('');
  const [brandModel, setBrandModel] = useState('Toyota Yaris');
  const [roofRack, setRoofRack] = useState(false);
  const [maxCargoKg, setMaxCargoKg] = useState(50);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!isOpen) return null;

  const selectedCatalog =
    VEHICLE_CATALOG.find((c) => c.type === vehicleType) || VEHICLE_CATALOG[1];

  const handleSelectType = (type: string) => {
    setVehicleType(type);
    const cat = VEHICLE_CATALOG.find((c) => c.type === type);
    if (cat) {
      setBrandModel(cat.example);
      setMaxCargoKg(cat.cargoKg);
      setRoofRack(type === 'STATION_WAGON');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!plate.trim()) {
      setFeedback({ type: 'err', text: 'Ingresa la placa de tu vehículo (ej. B1A-789).' });
      return;
    }
    if (!user?.id) {
      setFeedback({ type: 'err', text: 'Debes iniciar sesión para registrar tu vehículo.' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        owner_id: user.id,
        plate: plate.trim().toUpperCase(),
        brand_model: brandModel.trim() || selectedCatalog.example,
        vehicle_type: vehicleType === 'STATION_WAGON' || vehicleType === 'MOTOTAXI' ? 'SEDAN' : vehicleType,
        capacity: selectedCatalog.seats,
        roof_rack: roofRack,
        max_cargo_kg: maxCargoKg,
        status: 'DISPONIBLE',
      };

      const { error } = await supabase
        .from('vehicles')
        .upsert(payload, { onConflict: 'plate' });

      if (error) {
        setFeedback({ type: 'err', text: error.message });
      } else {
        setFeedback({ type: 'ok', text: 'Vehículo guardado correctamente en tu perfil.' });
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
        className="w-full sm:max-w-2xl bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-5 border-b border-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
              <Car className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">Configurar mi vehículo</h2>
              <p className="text-sm text-muted">
                Elige la categoría real de tu unidad para la cabina en vivo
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

          {/* Categoría de vehículo */}
          <div className="space-y-2.5">
            <label className="block text-sm font-bold text-ink">Tipo de unidad</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {VEHICLE_CATALOG.map((cat) => {
                const active = vehicleType === cat.type;
                return (
                  <button
                    key={cat.type}
                    type="button"
                    onClick={() => handleSelectType(cat.type)}
                    className={`text-left px-4 py-3.5 rounded-xl border transition-colors ${
                      active
                        ? 'bg-brand/10 border-brand text-ink'
                        : 'bg-surface border-line hover:bg-subtle'
                    }`}
                  >
                    <div className="text-sm font-bold text-ink">{cat.label}</div>
                    <div className="text-[13px] text-muted mt-0.5">
                      {cat.seats} pasajeros · hasta {cat.cargoKg} kg
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vista previa + campos */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
            <div className="p-5 rounded-2xl bg-subtle/50 border border-line flex flex-col items-center justify-center">
              <div className="w-full max-w-[200px]">
                <RealisticVehicleSVG category={vehicleType} plate={plate || 'B1A-789'} seats={[]} />
              </div>
              <div className="mt-3 text-sm font-semibold text-ink">{selectedCatalog.label}</div>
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
                <label className="block text-sm font-semibold text-ink">Marca y modelo</label>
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
                  Capacidad de carga (kg)
                </label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={maxCargoKg}
                  onChange={(e) => setMaxCargoKg(Number(e.target.value))}
                  className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line font-mono text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>

              <label className="flex items-center justify-between px-4 py-3 rounded-xl bg-subtle/50 border border-line cursor-pointer">
                <span className="text-sm font-medium text-ink">Cuenta con parrilla en techo</span>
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
            {saving ? 'Guardando unidad…' : 'Guardar configuración del vehículo'}
          </button>
        </form>
      </div>
    </div>
  );
}
