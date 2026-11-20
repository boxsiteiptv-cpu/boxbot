ALTER TABLE public.agent_config ADD COLUMN IF NOT EXISTS distribuidor_ativo boolean NOT NULL DEFAULT false;

CREATE TABLE public.agent_specialist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  nome text NOT NULL,
  quando_usar text NOT NULL DEFAULT '',
  prompt text NOT NULL DEFAULT '',
  ativo boolean NOT NULL DEFAULT true,
  ordem int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_specialist TO authenticated;
GRANT ALL ON public.agent_specialist TO service_role;
ALTER TABLE public.agent_specialist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "specialist read" ON public.agent_specialist FOR SELECT TO authenticated USING (public.has_company_access(company_id));
CREATE POLICY "specialist write" ON public.agent_specialist FOR ALL TO authenticated
  USING (public.has_company_role(company_id, ARRAY['owner','admin']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['owner','admin']));
CREATE INDEX ON public.agent_specialist(company_id);

CREATE TABLE public.conversation_route (
  company_id uuid NOT NULL,
  numero text NOT NULL,
  specialist_id uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, numero)
);
GRANT SELECT ON public.conversation_route TO authenticated;
GRANT ALL ON public.conversation_route TO service_role;
ALTER TABLE public.conversation_route ENABLE ROW LEVEL SECURITY;
CREATE POLICY "route read" ON public.conversation_route FOR SELECT TO authenticated USING (public.has_company_access(company_id));