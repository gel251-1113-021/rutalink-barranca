/**
 * Utilidades geodésicas WGS84 para medición de distancias, perímetros, áreas y ETA.
 * Opera 100% en cliente sin dependencia de APIs externas (Coste Cero).
 */

const EARTH_RADIUS_M = 6371008.8;

export interface GeoPoint {
  lat: number;
  lng: number;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Distancia geodésica exacta entre dos puntos WGS84 en metros (Fórmula de Haversine).
 */
export function haversineDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Longitud total de una polilínea en metros.
 */
export function calculatePathLengthMeters(points: GeoPoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Área esférica aproximada de un polígono en metros cuadrados (algoritmo de exceso esférico).
 */
export function calculatePolygonAreaSqMeters(points: GeoPoint[]): number {
  if (points.length < 3) return 0;
  let total = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    total += toRad(p2.lng - p1.lng) * (2 + Math.sin(toRad(p1.lat)) + Math.sin(toRad(p2.lat)));
  }
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatArea(sqMeters: number): string {
  if (sqMeters < 10000) {
    return `${Math.round(sqMeters).toLocaleString('es-PE')} m²`;
  }
  if (sqMeters < 1_000_000) {
    return `${(sqMeters / 10000).toFixed(2)} ha`;
  }
  return `${(sqMeters / 1_000_000).toFixed(2)} km²`;
}

export function estimateMinutes(meters: number, mode: 'auto' | 'moto' | 'pie' = 'auto'): number {
  const speedKmh = mode === 'pie' ? 4.8 : mode === 'moto' ? 28 : 34;
  return Math.max(1, Math.round((meters / 1000 / speedKmh) * 60));
}
