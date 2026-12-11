-- ============================================================================
-- RUTALINK PERU V4 — CHAT PROVINCIAL PERSISTENTE Y ESTADO EN VIVO DE CABINA
-- ============================================================================

-- 1. Nota/aviso en vivo del conductor en su vehículo (ej. "Saliendo a la UNAB · S/ 2.00")
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS status_note TEXT DEFAULT '';

-- 2. Mensajería persistente por canal provincial (General / Comunidad / Directo)
CREATE TABLE IF NOT EXISTS public.provincial_chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ubigeo_prov CHAR(4) NOT NULL DEFAULT '1502',
    channel_key TEXT NOT NULL,
    sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    sender_name TEXT NOT NULL,
    sender_role TEXT NOT NULL DEFAULT 'PASAJERO',
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prov_chat_channel_time
  ON public.provincial_chat_messages (channel_key, created_at DESC);

ALTER TABLE public.provincial_chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura de mensajes de canal provincial" ON public.provincial_chat_messages;
CREATE POLICY "Lectura de mensajes de canal provincial"
  ON public.provincial_chat_messages
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Insercion autenticada en canal provincial" ON public.provincial_chat_messages;
CREATE POLICY "Insercion autenticada en canal provincial"
  ON public.provincial_chat_messages
  FOR INSERT
  WITH CHECK (auth.uid() = sender_id);
