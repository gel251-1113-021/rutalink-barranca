/**
 * Open Location Code (Plus Codes) — Implementación estándar sin dependencias externas.
 * Permite generar y decodificar códigos de ubicación precisos para zonas rurales,
 * anexos, AA.HH. y accesos sin numeración en las 196 provincias del Perú.
 */

const CODE_ALPHABET = '23456789CFGHJMPQRVWX';
const SEPARATOR = '+';
const SEPARATOR_POSITION = 8;
const PADDING_CHARACTER = '0';
const ENCODING_BASE = CODE_ALPHABET.length; // 20
const LATITUDE_MAX = 90;
const LONGITUDE_MAX = 180;
const PAIR_CODE_LENGTH = 10;
const PAIR_RESOLUTIONS = [20.0, 1.0, 0.05, 0.0025, 0.000125];
const GRID_COLUMNS = 4;
const GRID_ROWS = 5;

function clipLatitude(lat: number): number {
  return Math.min(LATITUDE_MAX, Math.max(-LATITUDE_MAX, lat));
}

function normalizeLongitude(lng: number): number {
  let result = lng;
  while (result < -LONGITUDE_MAX) result += 360;
  while (result >= LONGITUDE_MAX) result -= 360;
  return result;
}

/**
 * Codifica una coordenada WGS84 (lat, lng) en un Plus Code de 10 o 11 caracteres (ej. 57XW66W7+8Q).
 */
export function encodePlusCode(latitude: number, longitude: number, codeLength = 10): string {
  const lat = clipLatitude(latitude);
  const lng = normalizeLongitude(longitude);

  let adjustedLat = lat + LATITUDE_MAX;
  let adjustedLng = lng + LONGITUDE_MAX;

  // Evitar desborde exacto en el polo norte
  if (lat === LATITUDE_MAX) {
    adjustedLat -= 0.000001;
  }

  let code = '';
  let latVal = adjustedLat;
  let lngVal = adjustedLng;

  const pairPairs = Math.min(Math.floor(codeLength / 2), PAIR_RESOLUTIONS.length);
  for (let i = 0; i < pairPairs; i++) {
    const res = PAIR_RESOLUTIONS[i];
    const latDigit = Math.floor(latVal / res);
    const lngDigit = Math.floor(lngVal / res);
    latVal -= latDigit * res;
    lngVal -= lngDigit * res;
    code += CODE_ALPHABET[Math.min(ENCODING_BASE - 1, Math.max(0, latDigit))];
    code += CODE_ALPHABET[Math.min(ENCODING_BASE - 1, Math.max(0, lngDigit))];
    if (code.length === SEPARATOR_POSITION) {
      code += SEPARATOR;
    }
  }

  if (code.length < SEPARATOR_POSITION) {
    code = code.padEnd(SEPARATOR_POSITION, PADDING_CHARACTER) + SEPARATOR;
  }

  // Refinamiento de grilla (11+ dígitos, ~3m x 3m)
  if (codeLength > PAIR_CODE_LENGTH) {
    let latRes = PAIR_RESOLUTIONS[PAIR_RESOLUTIONS.length - 1];
    let lngRes = PAIR_RESOLUTIONS[PAIR_RESOLUTIONS.length - 1];
    for (let i = 0; i < codeLength - PAIR_CODE_LENGTH; i++) {
      latRes /= GRID_ROWS;
      lngRes /= GRID_COLUMNS;
      const row = Math.min(GRID_ROWS - 1, Math.floor(latVal / latRes));
      const col = Math.min(GRID_COLUMNS - 1, Math.floor(lngVal / lngRes));
      latVal -= row * latRes;
      lngVal -= col * lngRes;
      code += CODE_ALPHABET[row * GRID_COLUMNS + col];
    }
  }

  return code;
}

/**
 * Decodifica un Plus Code completo (ej. "57XW66W7+8Q") a su coordenada central { lat, lng }.
 */
export function decodePlusCode(rawCode: string): { lat: number; lng: number } | null {
  const clean = rawCode.trim().toUpperCase().replace(/\s+/g, '');
  const sepIndex = clean.indexOf(SEPARATOR);
  if (sepIndex !== SEPARATOR_POSITION) return null;

  const stripped = clean.replace(SEPARATOR, '').replace(/0+$/, '');
  if (stripped.length < 2) return null;

  let latLo = 0;
  let lngLo = 0;
  let latRes = PAIR_RESOLUTIONS[0];
  let lngRes = PAIR_RESOLUTIONS[0];

  const pairLen = Math.min(stripped.length, PAIR_CODE_LENGTH);
  for (let i = 0; i < pairLen; i += 2) {
    const latIdx = CODE_ALPHABET.indexOf(stripped[i]);
    const lngIdx = CODE_ALPHABET.indexOf(stripped[i + 1]);
    if (latIdx === -1 || lngIdx === -1) return null;

    const res = PAIR_RESOLUTIONS[i / 2];
    latLo += latIdx * res;
    lngLo += lngIdx * res;
    latRes = res;
    lngRes = res;
  }

  for (let i = PAIR_CODE_LENGTH; i < stripped.length; i++) {
    const idx = CODE_ALPHABET.indexOf(stripped[i]);
    if (idx === -1) return null;
    latRes /= GRID_ROWS;
    lngRes /= GRID_COLUMNS;
    const row = Math.floor(idx / GRID_COLUMNS);
    const col = idx % GRID_COLUMNS;
    latLo += row * latRes;
    lngLo += col * lngRes;
  }

  return {
    lat: Number((latLo + latRes / 2 - LATITUDE_MAX).toFixed(6)),
    lng: Number((lngLo + lngRes / 2 - LONGITUDE_MAX).toFixed(6)),
  };
}

/**
 * Formato corto legible para Perú (últimos 6-7 caracteres + provincia), ej. "66W7+8Q Barranca"
 */
export function formatShortPlusCode(fullCode: string, provinceName?: string): string {
  const shortPart = fullCode.length >= 10 ? fullCode.slice(4) : fullCode;
  return provinceName ? `${shortPart} · ${provinceName}` : shortPart;
}
