'use client';

import React from 'react';
import { X, Car, Users, Package, MessageSquare } from 'lucide-react';
import RealisticVehicleSVG from '../Branding/RealisticVehicleSVG';
import { getVehiclePresetById } from '../../lib/vehicles/catalog';

interface LiveCabinViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  driverName: string;
  plate: string;
  brandModel: string;
  status: string;
  statusNote?: string;
  vehicleType?: string;
  presetId?: string;
  bodyColor?: string;
  photoUrl?: string;
  cargoStatus?: string;
  baseFare?: number;
  expressFare?: number;
  allowsPets?: boolean;
  allowsCargo?: boolean;
  fareNotes?: string;
  seats: Array<{
    id: string;
    label: string;
    type: 'driver' | 'passenger';
    status: 'occupied' | 'free';
  }>;
  onStartChat?: () => void;
  onRequestRide?: () => void;
}

export default function LiveCabinViewerModal({
  isOpen,
  onClose,
  driverName,
  plate,
  brandModel,
  status,
  statusNote,
  vehicleType,
  presetId,
  bodyColor = '#0D7A5F',
  photoUrl,
  cargoStatus,
  baseFare,
  expressFare,
  allowsPets,
  allowsCargo,
  fareNotes,
  seats,
  onStartChat,
  onRequestRide,
}: LiveCabinViewerModalProps) {
  if (!isOpen) return null;

  const preset = presetId ? getVehiclePresetById(presetId) : null;
  const category = preset?.category || vehicleType || 'SEDAN';
  const resolvedSeats =
    seats && seats.length > 0 ? seats : preset ? preset.buildSeats() : [];
  const passengerSeats = resolvedSeats.filter((s) => s.type === 'passenger');
  const freeCount = passengerSeats.filter((s) => s.status === 'free').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={plate}
                className="w-12 h-12 rounded-xl object-cover border border-line shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-brand/10 border border-brand/30 text-brand flex items-center justify-center shrink-0">
                <Car className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-ink truncate">
                Asientos en vivo · {plate}
              </h2>
              <p className="text-sm text-muted truncate">
                {driverName} · {brandModel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar visor"
            className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Métricas en vivo */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-subtle/60 border border-line">
              <div className="text-xs text-muted flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-brand" />
                Libres
              </div>
              <div className="text-xl font-bold text-brand mt-0.5">
                {freeCount}/{passengerSeats.length}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-subtle/60 border border-line">
              <div className="text-xs text-muted">Estado</div>
              <div className="text-sm font-bold text-ink mt-1 truncate">
                {status.replace('_', ' ')}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-subtle/60 border border-line">
              <div className="text-xs text-muted flex items-center gap-1">
                <Package className="w-3.5 h-3.5 text-amberway" />
                Carga
              </div>
              <div className="text-sm font-bold text-ink mt-1 truncate">
                {cargoStatus || 'Libre'}
              </div>
            </div>
          </div>

          {statusNote && (
            <div className="p-3.5 rounded-xl bg-brand/5 border border-brand/25 text-sm text-ink">
              <span className="text-xs font-bold text-brand block mb-0.5">Aviso del conductor:</span>
              &ldquo;{statusNote}&rdquo;
            </div>
          )}

          {/* Tarifas configuradas por el conductor */}
          {(baseFare !== undefined || expressFare !== undefined) && (
            <div className="p-3.5 rounded-xl bg-subtle/60 border border-line space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">Pasaje por asiento</span>
                <span className="font-mono font-bold text-ink">S/ {Number(baseFare ?? 3).toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">Carrera expreso / privada</span>
                <span className="font-mono font-bold text-brand">S/ {Number(expressFare ?? 8).toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap pt-1">
                {allowsPets && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-brand/10 text-brand font-semibold">
                    Acepta mascotas
                  </span>
                )}
                {allowsCargo && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-amberway/10 text-amberway font-semibold">
                    Acepta cajas / equipaje
                  </span>
                )}
              </div>
              {fareNotes && <p className="text-xs text-muted pt-1">{fareNotes}</p>}
            </div>
          )}

          {/* Gemelo digital solo lectura en tiempo real (Verde = libre, Rojo = ocupado) */}
          <div className="p-5 rounded-2xl bg-subtle/50 border border-line flex flex-col items-center">
            <div className="w-full max-w-[220px]">
              <RealisticVehicleSVG
                category={category}
                bodyColor={bodyColor}
                plate={plate}
                interactive={false}
                seats={resolvedSeats.slice(0, 15)}
              />
            </div>
            <div className="mt-4 flex items-center gap-4 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-[#0D7A5F]">
                <span className="w-3 h-3 rounded-sm bg-[#0D7A5F] inline-block" />
                Disponible ({freeCount})
              </span>
              <span className="flex items-center gap-1.5 text-red-600">
                <span className="w-3 h-3 rounded-sm bg-red-600 inline-block" />
                Ocupado ({passengerSeats.length - freeCount})
              </span>
            </div>

            {passengerSeats.length > 0 && (
              <div className="mt-4 w-full grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {passengerSeats.map((s) => {
                  const isFree = s.status === 'free';
                  return (
                    <div
                      key={s.id}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-between ${
                        isFree
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-[#0D7A5F] text-[#0D7A5F]'
                          : 'bg-red-50 dark:bg-red-950/30 border-red-600 text-red-600'
                      }`}
                    >
                      <span className="truncate">{s.label}</span>
                      <span>{isFree ? 'Libre' : 'Lleno'}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {onRequestRide && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestRide();
                }}
                className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold"
              >
                Reservar asiento / Pedir carrera
              </button>
            )}
            {onStartChat && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartChat();
                }}
                className="w-full h-12 rounded-xl bg-surface hover:bg-subtle border border-line text-ink text-sm font-semibold flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4 text-brand" />
                Chat interno
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
