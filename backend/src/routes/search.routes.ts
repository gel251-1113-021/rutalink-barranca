import { Router, Response } from 'express';
import { dbPool } from '../config/db.js';
import { ProvinceRequest } from '../middleware/province.js';
import { BARRANCA_CURATED_PLACES } from '../data/barrancaPlaces.js';

const router = Router();

interface SearchItem {
  id: string;
  source: 'PARADERO' | 'CATALOGO' | 'OVERPASS' | 'PHOTON' | 'NOMINATIM';
  title: string;
  subtitle: string;
  category: string;
  lat: number;
  lng: number;
  distanceMeters?: number;
}

const overpassCache = new Map<string, { ts: number; items: SearchItem[] }>();

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const CATEGORY_OSM_FILTERS: Array<{ triggers: string[]; osmFilters: string[]; label: string }> = [
  { triggers: ['iglesia', 'parroquia', 'templo', 'capilla'], osmFilters: ['["amenity"="place_of_worship"]'], label: 'Iglesia' },
  { triggers: ['panaderia', 'pasteleria', 'pan'], osmFilters: ['["shop"="bakery"]'], label: 'Panadería' },
  { triggers: ['restaurante', 'comida', 'cevicheria', 'polleria', 'chifa', 'almuerzo'], osmFilters: ['["amenity"="restaurant"]', '["amenity"="fast_food"]'], label: 'Restaurante' },
  { triggers: ['campestre', 'recreo', 'piscina', 'campo'], osmFilters: ['["leisure"="resort"]', '["leisure"="swimming_pool"]', '["tourism"="camp_site"]', '["amenity"="restaurant"]["name"~"campestre|recreo",i]'], label: 'Campestre / Recreo' },
  { triggers: ['farmacia', 'botica', 'inkafarma', 'mifarma'], osmFilters: ['["amenity"="pharmacy"]'], label: 'Farmacia' },
  { triggers: ['hospital', 'clinica', 'posta', 'salud', 'essalud'], osmFilters: ['["amenity"="hospital"]', '["amenity"="clinic"]'], label: 'Salud' },
  { triggers: ['colegio', 'escuela', 'universidad', 'instituto', 'unab'], osmFilters: ['["amenity"="school"]', '["amenity"="university"]', '["amenity"="college"]'], label: 'Educación' },
  { triggers: ['grifo', 'gasolina', 'combustible'], osmFilters: ['["amenity"="fuel"]'], label: 'Grifo' },
  { triggers: ['banco', 'cajero', 'bcp', 'bbva', 'interbank', 'nacion'], osmFilters: ['["amenity"="bank"]', '["amenity"="atm"]'], label: 'Banco' },
  { triggers: ['hotel', 'hospedaje', 'hostal'], osmFilters: ['["tourism"="hotel"]', '["tourism"="hostel"]', '["tourism"="guest_house"]'], label: 'Hospedaje' },
  { triggers: ['mercado', 'supermercado', 'tienda', 'bodega'], osmFilters: ['["amenity"="marketplace"]', '["shop"="supermarket"]'], label: 'Mercado' },
  { triggers: ['parque', 'plaza'], osmFilters: ['["leisure"="park"]'], label: 'Parque / Plaza' },
  { triggers: ['cafe', 'cafeteria'], osmFilters: ['["amenity"="cafe"]'], label: 'Cafetería' },
  { triggers: ['comisaria', 'policia', 'pnp'], osmFilters: ['["amenity"="police"]'], label: 'Comisaría' },
];

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371008.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(a))));
}

/**
 * GET /api/search?q=...&lat=...&lng=...&bbox=minLng,minLat,maxLng,maxLat&provinceName=...
 * Motor de Geobúsqueda Provincial de 3 Niveles (Coste Cero):
 *  1) PostGIS + pg_trgm sobre paraderos demarcados por empresas/admins en la provincia activa
 *  2) Photon (Komoot/OSM) con bias geográfico y bbox provincial para autocompletado instantáneo
 *  3) Nominatim acotado al bbox provincial como respaldo
 */
router.get('/', async (req: ProvinceRequest, res: Response): Promise<void> => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const ubigeo = req.provinceUbigeo || '1502';
  const refLat = req.query.lat ? parseFloat(String(req.query.lat)) : NaN;
  const refLng = req.query.lng ? parseFloat(String(req.query.lng)) : NaN;
  const bboxStr = typeof req.query.bbox === 'string' ? req.query.bbox : '';
  const provinceName = typeof req.query.provinceName === 'string' ? req.query.provinceName : '';

  if (q.length < 2) {
    res.json({ ubigeo, results: [] });
    return;
  }

  const results: SearchItem[] = [];

  // NIVEL 1: Paraderos demarcados en nuestra BD PostGIS + pg_trgm (prioridad máxima local)
  try {
    const localQuery = await dbPool.query(
      `
      SELECT
        s.id,
        s.name,
        s.type,
        s.address_reference,
        g.name AS group_name,
        ST_Y(s.location::geometry) AS lat,
        ST_X(s.location::geometry) AS lng,
        GREATEST(similarity(s.name, $2), similarity(COALESCE(s.address_reference, ''), $2)) AS sim
      FROM public.stops s
      LEFT JOIN public.groups g ON g.id = s.group_id
      WHERE s.ubigeo_prov = $1
        AND s.is_active = TRUE
        AND (
          s.name ILIKE '%' || $2 || '%'
          OR COALESCE(s.address_reference, '') ILIKE '%' || $2 || '%'
          OR similarity(s.name, $2) > 0.22
        )
      ORDER BY sim DESC, s.name ASC
      LIMIT 6;
      `,
      [ubigeo, q]
    );

    for (const row of localQuery.rows) {
      const lat = Number(row.lat);
      const lng = Number(row.lng);
      results.push({
        id: `stop_${row.id}`,
        source: 'PARADERO',
        title: row.name,
        subtitle: [row.group_name, row.address_reference].filter(Boolean).join(' · ') || 'Paradero demarcado',
        category: row.type === 'BASE' ? 'Paradero base' : 'Paradero',
        lat,
        lng,
        distanceMeters:
          Number.isFinite(refLat) && Number.isFinite(refLng)
            ? haversineMeters(refLat, refLng, lat, lng)
            : undefined,
      });
    }
  } catch (err) {
    console.warn('[Search Level 1 PostGIS Warning]:', err);
  }

  // NIVEL 1B: Catálogo curado de toda la Provincia de Barranca (UBIGEO 1502) — respuesta instantánea
  const qNorm = normalizeText(q);
  if (ubigeo === '1502') {
    for (const p of BARRANCA_CURATED_PLACES) {
      const hay = normalizeText(`${p.title} ${p.subtitle} ${p.category} ${p.district} ${p.keywords.join(' ')}`);
      const tokens = qNorm.split(/\s+/).filter((t) => t.length >= 2);
      const matched = tokens.length > 0 && tokens.every((t) => hay.includes(t));
      if (matched) {
        results.push({
          id: p.id,
          source: 'CATALOGO',
          title: p.title,
          subtitle: `${p.subtitle} · ${p.district}`,
          category: p.category,
          lat: p.lat,
          lng: p.lng,
          distanceMeters:
            Number.isFinite(refLat) && Number.isFinite(refLng)
              ? haversineMeters(refLat, refLng, p.lat, p.lng)
              : undefined,
        });
      }
    }
  }

  // NIVEL 1C: Overpass OSM en vivo por categoría dentro del bbox provincial (iglesias, panaderías, restaurantes, etc.)
  const matchedCat = CATEGORY_OSM_FILTERS.find((c) => c.triggers.some((t) => qNorm.includes(t)));
  if (matchedCat) {
    const bboxParts = bboxStr.split(',').map(Number);
    // Overpass bbox es south,west,north,east (minLat,minLng,maxLat,maxLng)
    const ovBbox =
      ubigeo === '1502'
        ? '-10.92,-77.95,-10.55,-77.45'
        : bboxParts.length === 4 && bboxParts.every(Number.isFinite)
        ? `${bboxParts[1]},${bboxParts[0]},${bboxParts[3]},${bboxParts[2]}`
        : null;

    if (ovBbox) {
      const cacheKey = `${ubigeo}:${matchedCat.label}`;
      const cached = overpassCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
        for (const it of cached.items) {
          results.push({
            ...it,
            distanceMeters:
              Number.isFinite(refLat) && Number.isFinite(refLng)
                ? haversineMeters(refLat, refLng, it.lat, it.lng)
                : undefined,
          });
        }
      } else {
        try {
          const unionBody = matchedCat.osmFilters
            .map((f) => `node${f}(${ovBbox});way${f}(${ovBbox});`)
            .join('');
          const ovQuery = `[out:json][timeout:6];(${unionBody});out center 25;`;
          const ovRes = await fetch('https://overpass-api.de/api/interpreter', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'User-Agent': 'RutaLinkPeru/2.0 (rutalink.app)',
            },
            body: `data=${encodeURIComponent(ovQuery)}`,
            signal: AbortSignal.timeout(4500),
          });
          if (ovRes.ok) {
            const ovJson: any = await ovRes.json();
            const ovItems: SearchItem[] = [];
            for (const el of ovJson?.elements || []) {
              const lat = Number(el.lat ?? el.center?.lat);
              const lng = Number(el.lon ?? el.center?.lon);
              if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
              const tags = el.tags || {};
              const title = tags.name || tags.brand || matchedCat.label;
              const sub = [tags['addr:street'], tags['addr:district'] || tags['addr:city'] || provinceName || 'Barranca']
                .filter(Boolean)
                .join(', ');
              ovItems.push({
                id: `ov_${el.type}_${el.id}`,
                source: 'OVERPASS',
                title,
                subtitle: sub || matchedCat.label,
                category: matchedCat.label,
                lat,
                lng,
                distanceMeters:
                  Number.isFinite(refLat) && Number.isFinite(refLng)
                    ? haversineMeters(refLat, refLng, lat, lng)
                    : undefined,
              });
            }
            overpassCache.set(cacheKey, { ts: Date.now(), items: ovItems });
            results.push(...ovItems);
          }
        } catch {
          // Fallback silencioso a Photon y Nominatim
        }
      }
    }
  }

  // NIVEL 2: Photon Autocomplete con bias geográfico provincial
  try {
    const photonParams = new URLSearchParams({
      q: provinceName ? `${q} ${provinceName}` : q,
      limit: '8',
      lang: 'es',
    });
    if (Number.isFinite(refLat) && Number.isFinite(refLng)) {
      photonParams.set('lat', String(refLat));
      photonParams.set('lon', String(refLng));
    }
    if (bboxStr && bboxStr.split(',').length === 4) {
      photonParams.set('bbox', bboxStr);
    }

    const photonRes = await fetch(`https://photon.komoot.io/api/?${photonParams.toString()}`, {
      headers: { 'User-Agent': 'RutaLinkPeru/2.0 (rutalink.app)' },
      signal: AbortSignal.timeout(3500),
    });

    if (photonRes.ok) {
      const data: any = await photonRes.json();
      for (const feat of data?.features || []) {
        const coords = feat?.geometry?.coordinates;
        const props = feat?.properties || {};
        if (!Array.isArray(coords) || coords.length < 2) continue;
        // Filtrar solo Perú
        if (props.countrycode && String(props.countrycode).toUpperCase() !== 'PE') continue;

        const lng = Number(coords[0]);
        const lat = Number(coords[1]);
        const title = props.name || props.street || q;
        const subtitle = [props.street, props.district, props.city, props.county, props.state]
          .filter(Boolean)
          .join(', ');

        results.push({
          id: `ph_${props.osm_id || `${lat}_${lng}`}`,
          source: 'PHOTON',
          title,
          subtitle: subtitle || 'Perú',
          category: props.osm_value || props.osm_key || 'Lugar',
          lat,
          lng,
          distanceMeters:
            Number.isFinite(refLat) && Number.isFinite(refLng)
              ? haversineMeters(refLat, refLng, lat, lng)
              : undefined,
        });
      }
    }
  } catch {
    // Fallback al Nivel 3
  }

  // NIVEL 3: Respaldo Nominatim acotado al bbox provincial si hubo pocos resultados
  if (results.length < 3) {
    try {
      const nomParams = new URLSearchParams({
        format: 'json',
        limit: '6',
        countrycodes: 'pe',
        q: provinceName ? `${q}, ${provinceName}, Peru` : `${q}, Peru`,
      });
      const parts = bboxStr.split(',');
      if (parts.length === 4) {
        // Nominatim viewbox es minLng,maxLat,maxLng,minLat
        nomParams.set('viewbox', `${parts[0]},${parts[3]},${parts[2]},${parts[1]}`);
        nomParams.set('bounded', '1');
      }

      const nomRes = await fetch(`https://nominatim.openstreetmap.org/search?${nomParams.toString()}`, {
        headers: {
          'Accept-Language': 'es-PE,es',
          'User-Agent': 'RutaLinkPeru/2.0 (rutalink.app)',
        },
        signal: AbortSignal.timeout(4000),
      });

      if (nomRes.ok) {
        const list: any[] = (await nomRes.json()) as any[];
        for (const r of list || []) {
          const lat = parseFloat(r.lat);
          const lng = parseFloat(r.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          results.push({
            id: `nom_${r.place_id}`,
            source: 'NOMINATIM',
            title: r.name || String(r.display_name || '').split(',')[0],
            subtitle: r.display_name || '',
            category: r.type || 'Dirección',
            lat,
            lng,
            distanceMeters:
              Number.isFinite(refLat) && Number.isFinite(refLng)
                ? haversineMeters(refLat, refLng, lat, lng)
                : undefined,
          });
        }
      }
    } catch {
      // Silencioso
    }
  }

  // Deduplicación por título + cercanía (< 60m)
  const deduped: SearchItem[] = [];
  for (const item of results) {
    const duplicate = deduped.some(
      (existing) =>
        existing.title.toLowerCase() === item.title.toLowerCase() &&
        haversineMeters(existing.lat, existing.lng, item.lat, item.lng) < 80
    );
    if (!duplicate) deduped.push(item);
  }

  // Prioridad: Paraderos demarcados locales primero, luego Catálogo, luego cercanía real
  deduped.sort((a, b) => {
    const rank = (s: SearchItem['source']) =>
      s === 'PARADERO' ? 0 : s === 'CATALOGO' ? 1 : s === 'OVERPASS' ? 2 : 3;
    const diff = rank(a.source) - rank(b.source);
    if (diff !== 0) return diff;
    return (a.distanceMeters ?? 999999) - (b.distanceMeters ?? 999999);
  });

  res.json({ ubigeo, results: deduped.slice(0, 20) });
});

/**
 * GET /api/search/nearby?lat=...&lng=...&radius_m=5000
 * Devuelve paraderos demarcados "Cerca de mí" en la provincia activa ordenados por distancia real.
 */
router.get('/nearby', async (req: ProvinceRequest, res: Response): Promise<void> => {
  const ubigeo = req.provinceUbigeo || '1502';
  const lat = parseFloat(String(req.query.lat || ''));
  const lng = parseFloat(String(req.query.lng || ''));
  const radiusM = Math.min(25000, Math.max(500, parseInt(String(req.query.radius_m || '5000'), 10) || 5000));

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Debes enviar lat y lng válidos.' });
    return;
  }

  try {
    const query = await dbPool.query(
      `
      SELECT
        s.id,
        s.name,
        s.type,
        s.address_reference,
        s.ubigeo_prov,
        g.name AS group_name,
        ST_Y(s.location::geometry) AS lat,
        ST_X(s.location::geometry) AS lng,
        ROUND(ST_DistanceSphere(s.location, ST_SetSRID(ST_MakePoint($2, $3), 4326))) AS distance_meters
      FROM public.stops s
      LEFT JOIN public.groups g ON g.id = s.group_id
      WHERE s.ubigeo_prov = $1
        AND s.is_active = TRUE
        AND ST_DistanceSphere(s.location, ST_SetSRID(ST_MakePoint($2, $3), 4326)) <= $4
      ORDER BY distance_meters ASC
      LIMIT 25;
      `,
      [ubigeo, lng, lat, radiusM]
    );

    res.json({ ubigeo, stops: query.rows });
  } catch (err) {
    console.error('[Nearby Stops Error]:', err);
    res.status(500).json({ error: 'Error consultando paraderos cercanos.' });
  }
});

export default router;
