-- ============================================================================
-- RUTALINK PERU V2 — MIGRACION MULTI-PROVINCIA (196 UBIGEOs) Y WEB PUSH
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 1. PARTICIONAMIENTO LOGICO POR PROVINCIA (UBIGEO 4 DIGITOS)
ALTER TABLE public.stops ADD COLUMN IF NOT EXISTS ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502';
ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502';
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502';
ALTER TABLE public.routes ADD COLUMN IF NOT EXISTS ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502';
ALTER TABLE public.trips_and_agreements ADD COLUMN IF NOT EXISTS ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502';
ALTER TABLE public.waiting_passengers ADD COLUMN IF NOT EXISTS ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502';
ALTER TABLE public.passenger_dropoffs ADD COLUMN IF NOT EXISTS ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502';
ALTER TABLE public.group_chat_messages ADD COLUMN IF NOT EXISTS ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502';

CREATE INDEX IF NOT EXISTS idx_stops_ubigeo ON public.stops (ubigeo_prov);
CREATE INDEX IF NOT EXISTS idx_vehicles_ubigeo ON public.vehicles (ubigeo_prov);
CREATE INDEX IF NOT EXISTS idx_groups_ubigeo ON public.groups (ubigeo_prov);
CREATE INDEX IF NOT EXISTS idx_routes_ubigeo ON public.routes (ubigeo_prov);
CREATE INDEX IF NOT EXISTS idx_trips_ubigeo ON public.trips_and_agreements (ubigeo_prov);
CREATE INDEX IF NOT EXISTS idx_chat_ubigeo ON public.group_chat_messages (ubigeo_prov);

-- Indices de busqueda rapida por texto (pg_trgm) para direcciones y lugares locales
CREATE INDEX IF NOT EXISTS idx_stops_name_trgm ON public.stops USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_stops_addr_trgm ON public.stops USING GIN (address_reference gin_trgm_ops);

-- 2. SUSCRIPCIONES WEB PUSH (NOTIFICACIONES PUSH NATIVAS VAPID A COSTE CERO)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502',
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    user_agent TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_sub_user ON public.push_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_push_sub_ubigeo ON public.push_subscriptions (ubigeo_prov) WHERE is_active = TRUE;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuarios gestionan sus suscripciones push" ON public.push_subscriptions;
CREATE POLICY "Usuarios gestionan sus suscripciones push"
  ON public.push_subscriptions
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. BITACORA MULTI-PROVINCIA DIARIA (UN USUARIO PUEDE CRUZAR VARIAS PROVINCIAS AL DIA)
CREATE TABLE IF NOT EXISTS public.province_visits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    ubigeo_prov CHAR(4) NOT NULL,
    province_name TEXT NOT NULL,
    department_name TEXT NOT NULL,
    location GEOMETRY(Point, 4326),
    entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prov_visits_user_time ON public.province_visits (user_id, entered_at DESC);

ALTER TABLE public.province_visits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuarios ven su propia bitacora provincial" ON public.province_visits;
CREATE POLICY "Usuarios ven su propia bitacora provincial"
  ON public.province_visits
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. REPORTES VIALES EN TIEMPO REAL (CROWDSOURCING CON EXPIRACION Y REPUTACION)
CREATE TABLE IF NOT EXISTS public.live_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502',
    category TEXT NOT NULL CHECK (category IN ('TRAFICO', 'ACCIDENTE', 'OBRA', 'CIERRE', 'POLICIA', 'PARADERO_LLENO')),
    description TEXT,
    location GEOMETRY(Point, 4326) NOT NULL,
    upvotes INT NOT NULL DEFAULT 1,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '45 minutes'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_live_reports_ubigeo_exp ON public.live_reports (ubigeo_prov, expires_at);
CREATE INDEX IF NOT EXISTS idx_live_reports_geom ON public.live_reports USING GIST (location);

ALTER TABLE public.live_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura publica de reportes viales activos" ON public.live_reports;
CREATE POLICY "Lectura publica de reportes viales activos"
  ON public.live_reports
  FOR SELECT
  USING (expires_at > NOW());

DROP POLICY IF EXISTS "Usuarios autenticados crean reportes viales" ON public.live_reports;
CREATE POLICY "Usuarios autenticados crean reportes viales"
  ON public.live_reports
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);
