-- ============================================================================
-- RUTALINK PERU V7 — TARIFAS CONFIGURABLES Y RESERVAS / CARRERAS EN TIEMPO REAL
-- ============================================================================

-- 1. Tarifas configurables y condiciones de servicio en vehicles
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS base_fare NUMERIC(6,2) NOT NULL DEFAULT 3.00,
  ADD COLUMN IF NOT EXISTS express_fare NUMERIC(6,2) NOT NULL DEFAULT 8.00,
  ADD COLUMN IF NOT EXISTS allows_pets BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS allows_cargo BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS fare_notes TEXT DEFAULT '';

-- 2. Tabla persistente de Solicitudes de Carrera y Reservas Rápidas de Asiento
CREATE TABLE IF NOT EXISTS public.ride_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502',
    passenger_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    passenger_name TEXT NOT NULL,
    driver_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
    request_type TEXT NOT NULL DEFAULT 'ASIENTO' CHECK (request_type IN ('ASIENTO', 'CARRERA_EXPRESO')),
    seats_requested INT NOT NULL DEFAULT 1 CHECK (seats_requested >= 1 AND seats_requested <= 10),
    origin TEXT NOT NULL,
    destination TEXT NOT NULL,
    proposed_fare NUMERIC(6,2) NOT NULL DEFAULT 3.00,
    driver_fare NUMERIC(6,2),
    has_pets BOOLEAN NOT NULL DEFAULT FALSE,
    has_cargo BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK (status IN ('PENDIENTE', 'ACEPTADO', 'CONTRAOFERTA', 'RECHAZADO', 'CANCELADO', 'COMPLETADO')),
    driver_reply TEXT,
    security_pin CHAR(4) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ride_requests_passenger ON public.ride_requests (passenger_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ride_requests_driver ON public.ride_requests (driver_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ride_requests_ubigeo ON public.ride_requests (ubigeo_prov, status, created_at DESC);

ALTER TABLE public.ride_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Pasajero y conductor ven sus solicitudes" ON public.ride_requests;
CREATE POLICY "Pasajero y conductor ven sus solicitudes"
  ON public.ride_requests
  FOR SELECT
  USING (auth.uid() = passenger_id OR auth.uid() = driver_id OR driver_id IS NULL);

DROP POLICY IF EXISTS "Pasajero crea sus propias solicitudes" ON public.ride_requests;
CREATE POLICY "Pasajero crea sus propias solicitudes"
  ON public.ride_requests
  FOR INSERT
  WITH CHECK (auth.uid() = passenger_id);

DROP POLICY IF EXISTS "Participantes actualizan sus solicitudes" ON public.ride_requests;
CREATE POLICY "Participantes actualizan sus solicitudes"
  ON public.ride_requests
  FOR UPDATE
  USING (auth.uid() = passenger_id OR auth.uid() = driver_id OR driver_id IS NULL);
