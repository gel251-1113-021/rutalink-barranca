import { Router, Response } from 'express';
import { dbPool } from '../config/db.js';
import { ProvinceRequest } from '../middleware/province.js';

const router = Router();

interface SearchItem {
  id: string;
  source: 'PARADERO' | 'PHOTON' | 'NOMINATIM';
  title: string;
  subtitle: string;
  category: string;
  lat: number;
  lng: number;
  distanceMeters?: number;
}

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

  // Prioridad: Paraderos demarcados locales primero, luego orden por cercanía real
  deduped.sort((a, b) => {
    if (a.source === 'PARADERO' && b.source !== 'PARADERO') return -1;
    if (b.source === 'PARADERO' && a.source !== 'PARADERO') return 1;
    return (a.distanceMeters ?? 999999) - (b.distanceMeters ?? 999999);
  });

  res.json({ ubigeo, results: deduped.slice(0, 10) });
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
