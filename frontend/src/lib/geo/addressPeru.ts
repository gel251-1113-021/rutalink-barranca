/**
 * Normalizador y Parser de Direcciones Peruanas.
 * Estandariza nomenclatura vial local (Av., Jr., Psje., Ca., Mz., Lt., AA.HH., Urb., Int., Km)
 * antes de consultar búsquedas provinciales o geocodificadores.
 */

export interface ParsedPeruvianAddress {
  raw: string;
  normalized: string;
  viaType?: string;
  viaName?: string;
  number?: string;
  manzana?: string;
  lote?: string;
  interior?: string;
  settlementType?: string;
  settlementName?: string;
  isPlusCode: boolean;
  isCoordinates: boolean;
  coords?: { lat: number; lng: number };
}

const VIA_ALIASES: Array<[RegExp, string]> = [
  [/\b(av\.?|avenida)\b/gi, 'Avenida'],
  [/\b(jr\.?|jiron|jirón)\b/gi, 'Jirón'],
  [/\b(ca\.?|calle|cl\.?)\b/gi, 'Calle'],
  [/\b(psje\.?|pje\.?|pasaje)\b/gi, 'Pasaje'],
  [/\b(prol\.?|prolongacion|prolongación)\b/gi, 'Prolongación'],
  [/\b(carr\.?|carretera|panam\.?)\b/gi, 'Carretera'],
  [/\b(ov\.?|ovalo|óvalo)\b/gi, 'Óvalo'],
  [/\b(plz\.?|plaza)\b/gi, 'Plaza'],
  [/\b(pque\.?|parque)\b/gi, 'Parque'],
];

const SETTLEMENT_ALIASES: Array<[RegExp, string]> = [
  [/\b(aa\.?\s*hh\.?|aah+h?\.?|asentamiento humano)\b/gi, 'AA.HH.'],
  [/\b(urb\.?|urbanizacion|urbanización)\b/gi, 'Urb.'],
  [/\b(p\.?\s*j\.?|pueblo joven)\b/gi, 'Pueblo Joven'],
  [/\b(coop\.?|cooperativa)\b/gi, 'Cooperativa'],
  [/\b(asoc\.?|asociacion|asociación)\b/gi, 'Asociación'],
  [/\b(c\.?\s*p\.?|centro poblado)\b/gi, 'Centro Poblado'],
];

export function parsePeruvianAddress(input: string): ParsedPeruvianAddress {
  const raw = input.trim();
  if (!raw) {
    return { raw: '', normalized: '', isPlusCode: false, isCoordinates: false };
  }

  // 1. Detectar coordenadas directas: "-10.7512, -77.7604"
  const coordMatch = raw.match(/^\s*(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)\s*$/);
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lng = parseFloat(coordMatch[2]);
    if (lat >= -19 && lat <= 1 && lng >= -82 && lng <= -68) {
      return {
        raw,
        normalized: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        isPlusCode: false,
        isCoordinates: true,
        coords: { lat, lng },
      };
    }
  }

  // 2. Detectar Plus Code (ej. 57XW66W7+8Q o 66W7+8Q)
  const plusMatch = raw.match(/\b[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}\b/i);
  if (plusMatch) {
    return {
      raw,
      normalized: raw.toUpperCase(),
      isPlusCode: true,
      isCoordinates: false,
    };
  }

  let normalized = raw.replace(/\s+/g, ' ');
  for (const [pattern, canonical] of VIA_ALIASES) {
    normalized = normalized.replace(pattern, canonical);
  }
  for (const [pattern, canonical] of SETTLEMENT_ALIASES) {
    normalized = normalized.replace(pattern, canonical);
  }

  const mzMatch = normalized.match(/\b(?:mz\.?|manzana)\s*([a-z0-9]+)/i);
  const ltMatch = normalized.match(/\b(?:lt\.?|lote)\s*([a-z0-9-]+)/i);
  const intMatch = normalized.match(/\b(?:int\.?|interior|dpto\.?|piso)\s*([a-z0-9-]+)/i);
  const viaMatch = normalized.match(/\b(Avenida|Jirón|Calle|Pasaje|Prolongación|Carretera|Óvalo|Plaza|Parque)\s+([^,0-9]+)/i);
  const numMatch = normalized.match(/\b(?:nro\.?|n°|#)?\s*(\d{1,5})\b/i);
  const settMatch = normalized.match(/\b(AA\.HH\.|Urb\.|Pueblo Joven|Cooperativa|Asociación|Centro Poblado)\s+([^,]+)/i);

  return {
    raw,
    normalized: normalized.trim(),
    viaType: viaMatch?.[1],
    viaName: viaMatch?.[2]?.trim(),
    number: numMatch?.[1],
    manzana: mzMatch?.[1]?.toUpperCase(),
    lote: ltMatch?.[1]?.toUpperCase(),
    interior: intMatch?.[1]?.toUpperCase(),
    settlementType: settMatch?.[1],
    settlementName: settMatch?.[2]?.trim(),
    isPlusCode: false,
    isCoordinates: false,
  };
}
