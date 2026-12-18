'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import { useMapStore } from '../../store/useMapStore';
import {
  createProvinceBoundaryGeoJSON,
  resolveProvinceFromCoords,
} from '../../lib/geo/peruProvinces';
import { encodePlusCode } from '../../lib/geo/plusCodes';
import { StopPoint, VehicleUnit } from '../../types';
import { LivePresenceItem, LiveRoadReport } from '../../lib/realtimeClient';

interface PeruMapEngineProps {
  vehicles: VehicleUnit[];
  stops: StopPoint[];
  liveUsers?: LivePresenceItem[];
  liveReports?: LiveRoadReport[];
  onSelectVehicle?: (vehicle: VehicleUnit) => void;
  onSelectStop?: (stop: StopPoint) => void;
  onSelectLiveUser?: (liveUser: LivePresenceItem) => void;
  flyToTarget?: { lat: number; lng: number; zoom?: number; ts: number } | null;
}

// Estilos cartográficos 100% gratuitos, sin API Key y sin marcas de agua.
// Cada fuente define su maxzoom real para que MapLibre haga over-zoom suave y NUNCA muestre "Map data not yet available".
const DAY_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm_day: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-day-layer',
      type: 'raster',
      source: 'osm_day',
    },
  ],
};

const NIGHT_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    esri_dark_base: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 16,
      attribution: '© Esri, HERE, Garmin, OpenStreetMap contributors',
    },
    esri_dark_ref: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 16,
    },
  },
  layers: [
    {
      id: 'esri-dark-base-layer',
      type: 'raster',
      source: 'esri_dark_base',
    },
    {
      id: 'esri-dark-ref-layer',
      type: 'raster',
      source: 'esri_dark_ref',
    },
  ],
};

const SATELLITE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    esri_sat: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 17,
      attribution: 'Tiles © Esri — Maxar, Earthstar Geographics',
    },
  },
  layers: [
    {
      id: 'esri-satellite-layer',
      type: 'raster',
      source: 'esri_sat',
      paint: {
        'raster-contrast': 0.08,
        'raster-saturation': 0.06,
      },
    },
  ],
};

const HYBRID_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    esri_sat: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 17,
      attribution: 'Tiles © Esri — Maxar, Earthstar Geographics',
    },
    esri_roads: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 17,
    },
    esri_places: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 17,
    },
  },
  layers: [
    {
      id: 'esri-satellite-base',
      type: 'raster',
      source: 'esri_sat',
    },
    {
      id: 'esri-hybrid-roads',
      type: 'raster',
      source: 'esri_roads',
    },
    {
      id: 'esri-hybrid-places',
      type: 'raster',
      source: 'esri_places',
    },
  ],
};

function getMapStyleForMode(mode: 'day' | 'night' | 'satellite' | 'hybrid') {
  if (mode === 'night') return NIGHT_STYLE;
  if (mode === 'satellite') return SATELLITE_STYLE;
  if (mode === 'hybrid') return HYBRID_STYLE;
  return DAY_STYLE;
}

let pmtilesProtocolRegistered = false;

export default function PeruMapEngine({
  vehicles,
  stops,
  liveUsers = [],
  liveReports = [],
  onSelectVehicle,
  onSelectStop,
  onSelectLiveUser,
  flyToTarget,
}: PeruMapEngineProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [mapReady, setMapReady] = useState(false);

  const activeProvince = useMapStore((s) => s.activeProvince);
  const skipNextProvinceFly = useMapStore((s) => s.skipNextProvinceFly);
  const clearSkipNextProvinceFly = useMapStore((s) => s.clearSkipNextProvinceFly);
  const themeMode = useMapStore((s) => s.themeMode);
  const toolMode = useMapStore((s) => s.toolMode);
  const showProvinceBoundary = useMapStore((s) => s.showProvinceBoundary);
  const showVehiclesLayer = useMapStore((s) => s.showVehiclesLayer);
  const showStopsLayer = useMapStore((s) => s.showStopsLayer);
  const userGps = useMapStore((s) => s.userGps);
  const selectedPoint = useMapStore((s) => s.selectedPoint);
  const measurePoints = useMapStore((s) => s.measurePoints);
  const parkingSpot = useMapStore((s) => s.parkingSpot);
  const savedPins = useMapStore((s) => s.savedPins);
  const activeLiveGroup = useMapStore((s) => s.activeLiveGroup);
  const customLayers = useMapStore((s) => s.customLayers);
  const setSelectedPoint = useMapStore((s) => s.setSelectedPoint);
  const addMeasurePoint = useMapStore((s) => s.addMeasurePoint);

  const toolModeRef = useRef(toolMode);
  useEffect(() => {
    toolModeRef.current = toolMode;
  }, [toolMode]);

  // 1. Inicializar MapLibre GL JS + protocolo PMTiles
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    if (!pmtilesProtocolRegistered) {
      const protocol = new Protocol();
      maplibregl.addProtocol('pmtiles', protocol.tile);
      pmtilesProtocolRegistered = true;
    }

    // Restaurar último viewport guardado para que al recargar la página permanezca en la misma ubicación y zoom
    let initialCenter: [number, number] = activeProvince.center;
    let initialZoom = 13.5;
    try {
      const savedVp = localStorage.getItem('rutalink_last_viewport');
      if (savedVp) {
        const parsedVp = JSON.parse(savedVp);
        if (
          Number.isFinite(parsedVp?.lng) &&
          Number.isFinite(parsedVp?.lat) &&
          Number.isFinite(parsedVp?.zoom)
        ) {
          initialCenter = [parsedVp.lng, parsedVp.lat];
          initialZoom = parsedVp.zoom;
        }
      }
    } catch {
      // usar centro provincial por defecto
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getMapStyleForMode(themeMode),
      center: initialCenter,
      zoom: initialZoom,
      maxZoom: 19.5,
      pitch: 0,
      bearing: 0,
      maxBounds: [
        [-82.5, -19.2], // Suroeste Perú
        [-68.0, 0.5], // Noreste Perú
      ],
      attributionControl: false,
    });

    map.on('moveend', () => {
      try {
        const c = map.getCenter();
        localStorage.setItem(
          'rutalink_last_viewport',
          JSON.stringify({ lat: c.lat, lng: c.lng, zoom: map.getZoom() })
        );
      } catch {
        // ignorar
      }
    });

    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      'bottom-right'
    );
    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }),
      'bottom-right'
    );
    map.addControl(
      new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }),
      'bottom-right'
    );

    map.on('load', () => {
      setMapReady(true);
    });

    map.on('style.load', () => {
      setMapReady(true);
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      const { lat, lng } = e.lngLat;
      const currentTool = toolModeRef.current;

      if (currentTool === 'measure_distance' || currentTool === 'measure_area') {
        addMeasurePoint({ lat, lng });
        return;
      }

      const resolved = resolveProvinceFromCoords(lat, lng);
      const plusCode = encodePlusCode(lat, lng, 10);
      setSelectedPoint({
        lat,
        lng,
        title: `Punto en ${resolved.province.name}`,
        subtitle: `${resolved.province.department} · UBIGEO ${resolved.province.ubigeo}`,
        plusCode,
        provinceUbigeo: resolved.province.ubigeo,
        provinceName: resolved.province.name,
      });
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Cambiar estilo día/noche limpiamente
  const prevThemeRef = useRef(themeMode);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevThemeRef.current === themeMode) return;
    prevThemeRef.current = themeMode;
    setMapReady(false);
    map.setStyle(getMapStyleForMode(themeMode));
  }, [themeMode]);

  // 3. Volar suavemente cuando cambia la provincia activa (excepto al hidratar viewport guardado)
  const prevUbigeoRef = useRef(activeProvince.ubigeo);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevUbigeoRef.current === activeProvince.ubigeo) return;
    prevUbigeoRef.current = activeProvince.ubigeo;
    if (skipNextProvinceFly) {
      clearSkipNextProvinceFly();
      return;
    }
    map.flyTo({
      center: activeProvince.center,
      zoom: 13.2,
      speed: 1.4,
      essential: true,
    });
  }, [activeProvince, skipNextProvinceFly, clearSkipNextProvinceFly]);

  // 4. Volar hacia un destino buscado o GPS
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;
    map.flyTo({
      center: [flyToTarget.lng, flyToTarget.lat],
      zoom: flyToTarget.zoom ?? 15.5,
      speed: 1.5,
      essential: true,
    });
  }, [flyToTarget]);

  // 5. Capa GeoJSON de delimitación provincial + líneas/polígonos de medición
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !map.isStyleLoaded()) return;

    // A) Delimitación provincial
    const boundaryData = createProvinceBoundaryGeoJSON(activeProvince);
    const boundarySrc = map.getSource('active-province-boundary') as maplibregl.GeoJSONSource | undefined;

    if (boundarySrc) {
      boundarySrc.setData(boundaryData as any);
    } else {
      map.addSource('active-province-boundary', {
        type: 'geojson',
        data: boundaryData as any,
      });
      map.addLayer({
        id: 'active-province-fill',
        type: 'fill',
        source: 'active-province-boundary',
        paint: {
          'fill-color': themeMode === 'night' ? '#22C58B' : '#0D7A5F',
          'fill-opacity': 0.04,
        },
      });
      map.addLayer({
        id: 'active-province-line',
        type: 'line',
        source: 'active-province-boundary',
        paint: {
          'line-color': themeMode === 'night' ? '#22C58B' : '#0D7A5F',
          'line-width': 2.5,
          'line-dasharray': [4, 3],
          'line-opacity': 0.75,
        },
      });
    }

    const vis = showProvinceBoundary ? 'visible' : 'none';
    if (map.getLayer('active-province-fill')) {
      map.setLayoutProperty('active-province-fill', 'visibility', vis);
    }
    if (map.getLayer('active-province-line')) {
      map.setLayoutProperty('active-province-line', 'visibility', vis);
    }

    // B) Medición de distancia / área
    const lineCoords = measurePoints.map((p) => [p.lng, p.lat]);
    const polygonCoords =
      toolMode === 'measure_area' && lineCoords.length >= 3
        ? [[...lineCoords, lineCoords[0]]]
        : [];

    const measureGeoJson = {
      type: 'FeatureCollection',
      features: [
        ...(lineCoords.length >= 2
          ? [
              {
                type: 'Feature',
                properties: { kind: 'line' },
                geometry: { type: 'LineString', coordinates: lineCoords },
              },
            ]
          : []),
        ...(polygonCoords.length > 0
          ? [
              {
                type: 'Feature',
                properties: { kind: 'polygon' },
                geometry: { type: 'Polygon', coordinates: polygonCoords },
              },
            ]
          : []),
      ],
    };

    const measureSrc = map.getSource('measure-geometry') as maplibregl.GeoJSONSource | undefined;
    if (measureSrc) {
      measureSrc.setData(measureGeoJson as any);
    } else {
      map.addSource('measure-geometry', {
        type: 'geojson',
        data: measureGeoJson as any,
      });
      map.addLayer({
        id: 'measure-polygon-fill',
        type: 'fill',
        source: 'measure-geometry',
        filter: ['==', '$type', 'Polygon'],
        paint: {
          'fill-color': '#D97706',
          'fill-opacity': 0.2,
        },
      });
      map.addLayer({
        id: 'measure-line-stroke',
        type: 'line',
        source: 'measure-geometry',
        paint: {
          'line-color': '#D97706',
          'line-width': 3.5,
        },
      });
    }
  }, [mapReady, activeProvince, showProvinceBoundary, measurePoints, toolMode, themeMode]);

  // 6. Marcadores interactivos (GPS, punto seleccionado, medición, parking, paraderos, vehículos, capas My Maps)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // GPS del usuario
    if (userGps) {
      const el = document.createElement('div');
      el.className = 'w-5 h-5 rounded-full bg-[#0D7A5F] border-[3px] border-white shadow-lg ring-4 ring-[#0D7A5F]/25';
      el.title = 'Tu ubicación actual';
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([userGps.lng, userGps.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    // Punto seleccionado
    if (selectedPoint) {
      const el = document.createElement('div');
      el.className =
        'w-7 h-7 rounded-full bg-[#14171A] text-white border-2 border-white shadow-xl flex items-center justify-center text-xs font-bold cursor-pointer';
      el.innerHTML = '●';
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([selectedPoint.lng, selectedPoint.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    // Estacionamiento guardado
    if (parkingSpot) {
      const el = document.createElement('div');
      el.className =
        'w-8 h-8 rounded-lg bg-[#D97706] text-white border-2 border-white shadow-lg flex items-center justify-center text-sm font-extrabold';
      el.textContent = 'P';
      el.title = parkingSpot.note;
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([parkingSpot.lng, parkingSpot.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    // Pines permanentes y temporales guardados por el usuario (estilo Google Maps)
    savedPins.forEach((pin) => {
      if (!Number.isFinite(pin.lat) || !Number.isFinite(pin.lng)) return;
      const isTemp = pin.kind === 'TEMPORARY';
      const el = document.createElement('button');
      el.type = 'button';
      el.className = isTemp
        ? 'px-2.5 py-1 rounded-full bg-[#D97706] text-white border-2 border-white shadow-lg text-xs font-bold whitespace-nowrap hover:scale-105 transition-transform'
        : 'px-2.5 py-1 rounded-full bg-[#111827] text-white border-2 border-white shadow-lg text-xs font-bold whitespace-nowrap hover:scale-105 transition-transform';
      el.textContent = `${isTemp ? '⏱' : '★'} ${pin.label}`;
      el.title = isTemp ? `Pin temporal · ${pin.plusCode}` : `Lugar guardado · ${pin.plusCode}`;
      el.onclick = (ev) => {
        ev.stopPropagation();
        setSelectedPoint({
          lat: pin.lat,
          lng: pin.lng,
          title: pin.label,
          subtitle: isTemp ? 'Pin temporal de recojo / guía' : 'Lugar permanente guardado',
          plusCode: pin.plusCode,
          provinceUbigeo: pin.provinceUbigeo,
          provinceName: activeProvince.name,
        });
      };
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      markersRef.current.push(marker);
    });

    // Vértices de medición
    measurePoints.forEach((pt, idx) => {
      const el = document.createElement('div');
      el.className =
        'w-6 h-6 rounded-full bg-[#D97706] text-white border-2 border-white shadow flex items-center justify-center text-xs font-bold';
      el.textContent = String(idx + 1);
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([pt.lng, pt.lat])
        .addTo(map);
      markersRef.current.push(marker);
    });

    // Paraderos
    if (showStopsLayer) {
      stops.forEach((stop) => {
        if (!Number.isFinite(stop.latitude) || !Number.isFinite(stop.longitude)) return;
        const el = document.createElement('button');
        el.type = 'button';
        el.className =
          'px-2.5 py-1 rounded-full bg-white text-[#14171A] border border-[#0D7A5F] shadow-md text-xs font-semibold hover:scale-105 transition-transform whitespace-nowrap';
        el.textContent = stop.name;
        el.onclick = (ev) => {
          ev.stopPropagation();
          onSelectStop?.(stop);
        };
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([stop.longitude, stop.latitude])
          .addTo(map);
        markersRef.current.push(marker);
      });
    }

    // Vehículos activos
    if (showVehiclesLayer) {
      vehicles.forEach((v) => {
        if (!Number.isFinite(v.latitude) || !Number.isFinite(v.longitude)) return;
        const el = document.createElement('button');
        el.type = 'button';
        el.className =
          'px-2.5 py-1 rounded-lg bg-[#0D7A5F] text-white border-2 border-white shadow-lg text-xs font-bold hover:scale-105 transition-transform whitespace-nowrap';
        el.textContent = v.plate || 'Unidad';
        el.onclick = (ev) => {
          ev.stopPropagation();
          onSelectVehicle?.(v);
        };
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([v.longitude, v.latitude])
          .addTo(map);
        markersRef.current.push(marker);
      });
    }

    // Usuarios transmitiendo GPS en tiempo real (Verde = conductor disponible, Rojo = lleno, Morado = compañero de grupo, Ámbar = pasajero)
    liveUsers.forEach((lu) => {
      if (!Number.isFinite(lu.lat) || !Number.isFinite(lu.lng)) return;
      const isDriver = lu.role === 'CONDUCTOR';
      const isFull = isDriver && (lu.driverStatus === 'LLENO' || lu.freeSeats === 0);
      const isGroupMate = Boolean(lu.groupId && activeLiveGroup && lu.groupId === activeLiveGroup.id);
      const el = document.createElement('button');
      el.type = 'button';
      el.className = isDriver
        ? isFull
          ? 'px-3 py-1.5 rounded-full bg-[#DC2626] text-white border-2 border-white shadow-lg text-xs font-bold whitespace-nowrap ring-4 ring-[#DC2626]/25 cursor-pointer hover:scale-105 transition-transform'
          : 'px-3 py-1.5 rounded-full bg-[#0D7A5F] text-white border-2 border-white shadow-lg text-xs font-bold whitespace-nowrap ring-4 ring-[#0D7A5F]/25 cursor-pointer hover:scale-105 transition-transform'
        : isGroupMate
        ? 'px-3 py-1.5 rounded-full bg-[#4F46E5] text-white border-2 border-white shadow-lg text-xs font-bold whitespace-nowrap ring-4 ring-[#4F46E5]/30 cursor-pointer hover:scale-105 transition-transform'
        : 'px-3 py-1.5 rounded-full bg-[#D97706] text-white border-2 border-white shadow-lg text-xs font-bold whitespace-nowrap ring-4 ring-[#D97706]/25 cursor-pointer hover:scale-105 transition-transform';
      const seatBadge =
        isDriver && lu.totalSeats !== undefined
          ? isFull
            ? ' · LLENO'
            : ` · ${lu.freeSeats ?? 0}/${lu.totalSeats}`
          : '';
      const groupTag = !isDriver && lu.groupName ? ` [${lu.groupName.slice(0, 12)}]` : '';
      el.textContent = isDriver
        ? `● ${lu.plate || lu.userName.split(' ')[0]}${seatBadge}`
        : `● ${lu.userName.split(' ')[0]}${groupTag}`;
      el.onclick = (ev) => {
        ev.stopPropagation();
        onSelectLiveUser?.(lu);
      };
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([lu.lng, lu.lat])
        .addTo(map);
      markersRef.current.push(marker);
    });

    // Reportes viales en tiempo real (Tráfico, Accidente, Obra, Cierre, Policía)
    const REPORT_LABELS: Record<string, string> = {
      TRAFICO: 'Tráfico',
      ACCIDENTE: 'Accidente',
      OBRA: 'Obra vial',
      CIERRE: 'Vía cerrada',
      POLICIA: 'Control',
      PARADERO_LLENO: 'Paradero lleno',
    };
    liveReports.forEach((rep) => {
      if (!Number.isFinite(rep.lat) || !Number.isFinite(rep.lng)) return;
      const el = document.createElement('div');
      el.className =
        'px-2.5 py-1 rounded-lg bg-[#DC2626] text-white border-2 border-white shadow-lg text-xs font-bold whitespace-nowrap';
      el.textContent = `! ${REPORT_LABELS[rep.category] || rep.category}`;
      el.title = rep.description || rep.category;
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([rep.lng, rep.lat])
        .addTo(map);
      markersRef.current.push(marker);
    });

    // Capas personalizadas (My Maps / CSV)
    customLayers.forEach((layer) => {
      if (!layer.visible) return;
      layer.points.forEach((pt) => {
        const el = document.createElement('div');
        el.className = 'w-4 h-4 rounded-full border-2 border-white shadow-md';
        el.style.backgroundColor = layer.color;
        el.title = `${layer.name}: ${pt.label}`;
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([pt.lng, pt.lat])
          .addTo(map);
        markersRef.current.push(marker);
      });
    });
  }, [
    mapReady,
    userGps,
    selectedPoint,
    parkingSpot,
    savedPins,
    activeLiveGroup,
    measurePoints,
    stops,
    vehicles,
    liveUsers,
    liveReports,
    showStopsLayer,
    showVehiclesLayer,
    customLayers,
    onSelectStop,
    onSelectVehicle,
    onSelectLiveUser,
  ]);

  return (
    <div className="relative w-full h-full">
      <div
        ref={containerRef}
        className={`w-full h-full ${
          toolMode !== 'explore' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />
      {!mapReady && (
        <div className="absolute inset-0 flex items-center justify-center bg-canvas/80 pointer-events-none z-10">
          <div className="px-5 py-3 rounded-xl bg-surface border border-line shadow-sm text-sm font-medium text-ink">
            Cargando cartografía vectorial de {activeProvince.name}…
          </div>
        </div>
      )}
    </div>
  );
}
