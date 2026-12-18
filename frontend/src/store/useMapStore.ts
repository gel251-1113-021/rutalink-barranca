'use client';

import { create } from 'zustand';
import {
  DEFAULT_PROVINCE_UBIGEO,
  getProvinceByUbigeo,
  PeruProvince,
  ProvinceVisitEntry,
  resolveProvinceFromCoords,
} from '../lib/geo/peruProvinces';
import { GeoPoint } from '../lib/geo/measure';
import { encodePlusCode } from '../lib/geo/plusCodes';

export type MapThemeMode = 'day' | 'night' | 'satellite' | 'hybrid';
export type MapToolMode = 'explore' | 'measure_distance' | 'measure_area';

export interface SelectedMapPoint {
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  plusCode: string;
  provinceUbigeo: string;
  provinceName: string;
}

export interface SavedParkingSpot {
  lat: number;
  lng: number;
  note: string;
  savedAt: string;
  plusCode: string;
  provinceUbigeo: string;
}

export interface SavedMapPin {
  id: string;
  lat: number;
  lng: number;
  label: string;
  kind: 'PERMANENT' | 'TEMPORARY';
  plusCode: string;
  provinceUbigeo: string;
  createdAt: string;
  expiresAt?: string;
}

export interface ActiveLiveGroup {
  id: string;
  name: string;
}

export interface CustomMapLayer {
  id: string;
  name: string;
  visible: boolean;
  color: string;
  points: Array<{ lat: number; lng: number; label: string }>;
}

interface MapStoreState {
  // Provincia operativa activa (dinámica por GPS, nunca fijada a la cuenta)
  activeProvince: PeruProvince;
  nearbyProvinces: PeruProvince[];
  provinceHistory: ProvinceVisitEntry[];
  provinceBannerMessage: string | null;
  skipNextProvinceFly: boolean;

  // Ubicación GPS actual
  userGps: GeoPoint | null;
  gpsSource: 'real' | 'simulated';

  // Apariencia y herramientas del mapa
  themeMode: MapThemeMode;
  toolMode: MapToolMode;
  showProvinceBoundary: boolean;
  showVehiclesLayer: boolean;
  showStopsLayer: boolean;

  // Interacción sobre el mapa
  selectedPoint: SelectedMapPoint | null;
  measurePoints: GeoPoint[];
  parkingSpot: SavedParkingSpot | null;
  savedPins: SavedMapPin[];
  activeLiveGroup: ActiveLiveGroup | null;
  customLayers: CustomMapLayer[];

  // Acciones
  setActiveProvince: (province: PeruProvince, coords?: GeoPoint, source?: 'real' | 'simulated') => void;
  hydrateSavedProvince: () => void;
  hydrateSavedPins: () => void;
  addSavedPin: (pin: Omit<SavedMapPin, 'id' | 'plusCode' | 'createdAt' | 'expiresAt'> & { durationMinutes?: number }) => void;
  removeSavedPin: (id: string) => void;
  setActiveLiveGroup: (group: ActiveLiveGroup | null) => void;
  clearSkipNextProvinceFly: () => void;
  updateGpsPosition: (lat: number, lng: number, source?: 'real' | 'simulated') => void;
  clearProvinceBanner: () => void;
  setThemeMode: (mode: MapThemeMode) => void;
  setToolMode: (tool: MapToolMode) => void;
  toggleLayer: (layer: 'boundary' | 'vehicles' | 'stops') => void;
  setSelectedPoint: (point: SelectedMapPoint | null) => void;
  addMeasurePoint: (point: GeoPoint) => void;
  undoMeasurePoint: () => void;
  clearMeasurePoints: () => void;
  saveParkingSpot: (lat: number, lng: number, note?: string) => void;
  clearParkingSpot: () => void;
  addCustomLayer: (layer: CustomMapLayer) => void;
  toggleCustomLayer: (id: string) => void;
  removeCustomLayer: (id: string) => void;
}

const initialProvince = getProvinceByUbigeo(DEFAULT_PROVINCE_UBIGEO);
const initialResolved = resolveProvinceFromCoords(initialProvince.center[1], initialProvince.center[0]);

export const useMapStore = create<MapStoreState>((set, get) => ({
  activeProvince: initialProvince,
  nearbyProvinces: initialResolved.nearbyProvinces,
  provinceHistory: [
    {
      ubigeo: initialProvince.ubigeo,
      name: initialProvince.name,
      department: initialProvince.department,
      enteredAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      lat: initialProvince.center[1],
      lng: initialProvince.center[0],
    },
  ],
  provinceBannerMessage: null,
  skipNextProvinceFly: false,

  userGps: null,
  gpsSource: 'real',

  themeMode: 'day',
  toolMode: 'explore',
  showProvinceBoundary: true,
  showVehiclesLayer: true,
  showStopsLayer: true,

  selectedPoint: null,
  measurePoints: [],
  parkingSpot: null,
  savedPins: [],
  activeLiveGroup: null,
  customLayers: [],

  setActiveProvince: (province, coords, source = 'simulated') => {
    const prev = get().activeProvince;
    const nowIso = new Date().toISOString();
    const targetLat = coords?.lat ?? province.center[1];
    const targetLng = coords?.lng ?? province.center[0];
    const resolved = resolveProvinceFromCoords(targetLat, targetLng);

    const history = [...get().provinceHistory];
    const lastEntry = history[history.length - 1];
    if (lastEntry && lastEntry.ubigeo === province.ubigeo) {
      lastEntry.lastSeenAt = nowIso;
      lastEntry.lat = targetLat;
      lastEntry.lng = targetLng;
    } else {
      history.push({
        ubigeo: province.ubigeo,
        name: province.name,
        department: province.department,
        enteredAt: nowIso,
        lastSeenAt: nowIso,
        lat: targetLat,
        lng: targetLng,
      });
    }

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('rutalink_last_ubigeo', province.ubigeo);
      } catch {
        // ignorar
      }
    }

    set({
      activeProvince: province,
      nearbyProvinces: resolved.nearbyProvinces,
      provinceHistory: history,
      userGps: coords ?? get().userGps,
      gpsSource: source,
      skipNextProvinceFly: false,
      provinceBannerMessage:
        prev.ubigeo !== province.ubigeo
          ? `Ingresaste a la provincia de ${province.name} (${province.department} · UBIGEO ${province.ubigeo})`
          : null,
    });
  },

  hydrateSavedProvince: () => {
    if (typeof window === 'undefined') return;
    try {
      const savedUbigeo = localStorage.getItem('rutalink_last_ubigeo');
      if (!savedUbigeo || savedUbigeo === get().activeProvince.ubigeo) return;
      const prov = getProvinceByUbigeo(savedUbigeo);
      if (!prov) return;
      const resolved = resolveProvinceFromCoords(prov.center[1], prov.center[0]);
      set({
        activeProvince: prov,
        nearbyProvinces: resolved.nearbyProvinces,
        skipNextProvinceFly: true,
      });
    } catch {
      // ignorar
    }
  },

  hydrateSavedPins: () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem('rutalink_saved_pins_v1');
      if (!raw) return;
      const parsed: SavedMapPin[] = JSON.parse(raw);
      const now = Date.now();
      const valid = Array.isArray(parsed)
        ? parsed.filter((p) => !p.expiresAt || new Date(p.expiresAt).getTime() > now)
        : [];
      set({ savedPins: valid });
      localStorage.setItem('rutalink_saved_pins_v1', JSON.stringify(valid));
    } catch {
      // ignorar
    }
  },

  addSavedPin: ({ lat, lng, label, kind, provinceUbigeo, durationMinutes = 120 }) => {
    const now = new Date();
    const newPin: SavedMapPin = {
      id: `pin_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      lat,
      lng,
      label: label.trim() || (kind === 'TEMPORARY' ? 'Punto temporal' : 'Lugar guardado'),
      kind,
      plusCode: encodePlusCode(lat, lng),
      provinceUbigeo,
      createdAt: now.toISOString(),
      expiresAt:
        kind === 'TEMPORARY'
          ? new Date(now.getTime() + durationMinutes * 60 * 1000).toISOString()
          : undefined,
    };
    const next = [newPin, ...get().savedPins].slice(0, 40);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('rutalink_saved_pins_v1', JSON.stringify(next));
      } catch {
        // ignorar
      }
    }
    set({ savedPins: next });
  },

  removeSavedPin: (id) => {
    const next = get().savedPins.filter((p) => p.id !== id);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('rutalink_saved_pins_v1', JSON.stringify(next));
      } catch {
        // ignorar
      }
    }
    set({ savedPins: next });
  },

  setActiveLiveGroup: (group) => set({ activeLiveGroup: group }),

  clearSkipNextProvinceFly: () => set({ skipNextProvinceFly: false }),

  updateGpsPosition: (lat, lng, source = 'real') => {
    const resolved = resolveProvinceFromCoords(lat, lng);
    const prev = get().activeProvince;
    const nowIso = new Date().toISOString();
    const history = [...get().provinceHistory];
    const lastEntry = history[history.length - 1];

    if (lastEntry && lastEntry.ubigeo === resolved.province.ubigeo) {
      lastEntry.lastSeenAt = nowIso;
      lastEntry.lat = lat;
      lastEntry.lng = lng;
    } else {
      history.push({
        ubigeo: resolved.province.ubigeo,
        name: resolved.province.name,
        department: resolved.province.department,
        enteredAt: nowIso,
        lastSeenAt: nowIso,
        lat,
        lng,
      });
    }

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('rutalink_last_ubigeo', resolved.province.ubigeo);
      } catch {
        // ignorar
      }
    }

    set({
      userGps: { lat, lng },
      gpsSource: source,
      activeProvince: resolved.province,
      nearbyProvinces: resolved.nearbyProvinces,
      provinceHistory: history,
      skipNextProvinceFly: false,
      provinceBannerMessage:
        prev.ubigeo !== resolved.province.ubigeo
          ? `Transición automática: ahora operas en ${resolved.province.name} (UBIGEO ${resolved.province.ubigeo})`
          : get().provinceBannerMessage,
    });
  },

  clearProvinceBanner: () => set({ provinceBannerMessage: null }),

  setThemeMode: (mode) => set({ themeMode: mode }),

  setToolMode: (tool) =>
    set({
      toolMode: tool,
      measurePoints: tool === 'explore' ? [] : get().measurePoints,
    }),

  toggleLayer: (layer) =>
    set((state) => ({
      showProvinceBoundary: layer === 'boundary' ? !state.showProvinceBoundary : state.showProvinceBoundary,
      showVehiclesLayer: layer === 'vehicles' ? !state.showVehiclesLayer : state.showVehiclesLayer,
      showStopsLayer: layer === 'stops' ? !state.showStopsLayer : state.showStopsLayer,
    })),

  setSelectedPoint: (point) => set({ selectedPoint: point }),

  addMeasurePoint: (point) => set((state) => ({ measurePoints: [...state.measurePoints, point] })),

  undoMeasurePoint: () =>
    set((state) => ({ measurePoints: state.measurePoints.slice(0, -1) })),

  clearMeasurePoints: () => set({ measurePoints: [] }),

  saveParkingSpot: (lat, lng, note = 'Mi vehículo estacionado') => {
    const prov = get().activeProvince;
    const spot: SavedParkingSpot = {
      lat,
      lng,
      note,
      savedAt: new Date().toISOString(),
      plusCode: encodePlusCode(lat, lng),
      provinceUbigeo: prov.ubigeo,
    };
    if (typeof window !== 'undefined') {
      localStorage.setItem('rutalink_parking_spot', JSON.stringify(spot));
    }
    set({ parkingSpot: spot });
  },

  clearParkingSpot: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('rutalink_parking_spot');
    }
    set({ parkingSpot: null });
  },

  addCustomLayer: (layer) =>
    set((state) => ({ customLayers: [...state.customLayers, layer] })),

  toggleCustomLayer: (id) =>
    set((state) => ({
      customLayers: state.customLayers.map((l) =>
        l.id === id ? { ...l, visible: !l.visible } : l
      ),
    })),

  removeCustomLayer: (id) =>
    set((state) => ({
      customLayers: state.customLayers.filter((l) => l.id !== id),
    })),
}));
