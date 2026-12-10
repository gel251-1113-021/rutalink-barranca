'use client';

import React, { useMemo, useState } from 'react';
import { MapPin, Search, X, Compass } from 'lucide-react';
import {
  PERU_PROVINCES,
  PeruProvince,
  searchProvinces,
} from '../../lib/geo/peruProvinces';

interface ProvinceSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeProvince: PeruProvince;
  onSelectProvince: (province: PeruProvince) => void;
}

const FEATURED_UBIGEOS = ['1502', '1508', '0211', '1501', '0701', '0401', '0801', '1301', '2001'];

export default function ProvinceSwitcherModal({
  isOpen,
  onClose,
  activeProvince,
  onSelectProvince,
}: ProvinceSwitcherModalProps) {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    if (!query.trim()) {
      const featured = FEATURED_UBIGEOS.map((u) =>
        PERU_PROVINCES.find((p) => p.ubigeo === u)
      ).filter(Boolean) as PeruProvince[];
      const rest = PERU_PROVINCES.filter((p) => !FEATURED_UBIGEOS.includes(p.ubigeo));
      return [...featured, ...rest];
    }
    return searchProvinces(query);
  }, [query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[88dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-5 border-b border-line flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-ink">
              196 Provincias del Perú
            </h2>
            <p className="text-sm text-muted mt-1">
              El sistema detecta tu provincia por GPS automáticamente. También puedes cambiar de provincia aquí para explorar o probar transiciones.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de provincia"
            className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Buscador amplio y legible */}
        <div className="px-6 py-4 border-b border-line bg-subtle/40">
          <div className="relative">
            <Search className="w-5 h-5 text-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar provincia, departamento o UBIGEO (ej. Barranca, 1502, Cusco)..."
              className="w-full h-12 pl-12 pr-4 rounded-xl bg-surface border border-line text-base text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand"
              autoFocus
            />
          </div>
        </div>

        {/* Lista de provincias */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1.5">
          {results.map((prov) => {
            const isCurrent = prov.ubigeo === activeProvince.ubigeo;
            return (
              <button
                key={prov.ubigeo}
                type="button"
                onClick={() => {
                  onSelectProvince(prov);
                  onClose();
                }}
                className={`w-full text-left px-4 py-3.5 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                  isCurrent
                    ? 'bg-brand/10 border-brand text-ink'
                    : 'bg-surface border-transparent hover:bg-subtle hover:border-line'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isCurrent ? 'bg-brand text-white' : 'bg-subtle text-muted'
                    }`}
                  >
                    {isCurrent ? <Compass className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-semibold text-ink truncate">
                      {prov.name}
                    </div>
                    <div className="text-sm text-muted truncate">
                      Departamento de {prov.department}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-sm font-medium px-2.5 py-1 rounded-lg bg-subtle text-muted shrink-0">
                  {prov.ubigeo}
                </span>
              </button>
            );
          })}

          {results.length === 0 && (
            <div className="py-12 text-center text-base text-muted">
              No se encontró ninguna provincia con &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
