-- ============================================================================
-- RUTALINK PERU V3 — ROLES ESTRICTOS, INVITACIONES DE EMPRESA, TBAC Y GEMELOS
-- ============================================================================

-- 1. ROL BASE INMUTABLE EN PERFILES (evita que un pasajero estándar escale privilegios)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS base_role user_role;

UPDATE public.profiles
SET base_role = active_role
WHERE base_role IS NULL;

ALTER TABLE public.profiles
  ALTER COLUMN base_role SET DEFAULT 'PASAJERO';

-- 2. CAMPOS ADICIONALES PARA GEMELO DIGITAL DE VEHICULOS (foto, color, preset)
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS photo_url TEXT,
  ADD COLUMN IF NOT EXISTS body_color TEXT DEFAULT '#0D7A5F',
  ADD COLUMN IF NOT EXISTS preset_id TEXT;

-- 3. CODIGOS DE INVITACION PARA CONDUCTORES AFILIADOS (EMITIDOS POR ADMIN_EMPRESA)
CREATE TABLE IF NOT EXISTS public.group_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE,
    target_role user_role NOT NULL DEFAULT 'CONDUCTOR_AFILIADO',
    max_uses INT NOT NULL DEFAULT 1,
    uses_count INT NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_group_invitations_code ON public.group_invitations (code) WHERE is_active = TRUE;

ALTER TABLE public.group_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins gestionan invitaciones de su grupo" ON public.group_invitations;
CREATE POLICY "Admins gestionan invitaciones de su grupo"
  ON public.group_invitations
  FOR ALL
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

-- 4. CREDENCIALES TBAC DE ENCARGADO DE PARADERO (ASOCIADAS A CORREO + TURNO HORARIO)
CREATE TABLE IF NOT EXISTS public.dispatcher_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    stop_id UUID REFERENCES public.stops(id) ON DELETE SET NULL,
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    assigned_email TEXT NOT NULL,
    assigned_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    shift_start TIME NOT NULL DEFAULT '06:00:00',
    shift_end TIME NOT NULL DEFAULT '18:00:00',
    days_of_week INT[] NOT NULL DEFAULT '{1,2,3,4,5,6}', -- 1=Lun .. 7=Dom
    invite_code TEXT NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dispatcher_cred_email ON public.dispatcher_credentials (lower(assigned_email));

ALTER TABLE public.dispatcher_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins gestionan credenciales TBAC" ON public.dispatcher_credentials;
CREATE POLICY "Admins gestionan credenciales TBAC"
  ON public.dispatcher_credentials
  FOR ALL
  USING (auth.uid() = created_by OR auth.uid() = assigned_user_id)
  WITH CHECK (auth.uid() = created_by);
