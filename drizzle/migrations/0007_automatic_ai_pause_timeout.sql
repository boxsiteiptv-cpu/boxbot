ALTER TABLE public.agent_config
  ADD COLUMN tempo_pausa_minutos integer NOT NULL DEFAULT 30,
  ADD CONSTRAINT agent_config_tempo_pausa_minutos_check
    CHECK (tempo_pausa_minutos IN (10, 20, 30, 60));

ALTER TABLE public.contact_pause
  ADD COLUMN pausado_ate timestamptz;

CREATE TABLE public.app_outbound_echo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  numero text NOT NULL,
  texto text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.app_outbound_echo TO service_role;

ALTER TABLE public.app_outbound_echo ENABLE ROW LEVEL SECURITY;

CREATE INDEX app_outbound_echo_lookup_idx
  ON public.app_outbound_echo (company_id, numero, created_at DESC);

COMMENT ON COLUMN public.agent_config.palavra_pausar IS 'DEPRECATED: substituído pela pausa automática com tempo_pausa_minutos.';
COMMENT ON COLUMN public.agent_config.palavra_despausar IS 'DEPRECATED: substituído pela retomada automática após pausado_ate.';
COMMENT ON COLUMN public.agent_config.tempo_pausa_minutos IS 'Tempo de retomada automática da IA após atendimento humano: 10, 20, 30 ou 60 minutos.';
COMMENT ON COLUMN public.contact_pause.pausado_ate IS 'Quando preenchido, a IA volta automaticamente após este horário; vazio indica pausa manual ou descadastro sem retomada automática.';
COMMENT ON TABLE public.app_outbound_echo IS 'Registro técnico temporário para reconhecer eco de mensagens enviadas pela própria plataforma no webhook.';