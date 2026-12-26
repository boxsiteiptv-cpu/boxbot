CREATE TABLE public.platform_ai_key (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  openai_key_ciphertext text NOT NULL,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.platform_ai_key FROM anon, authenticated;
GRANT ALL ON public.platform_ai_key TO service_role;
ALTER TABLE public.platform_ai_key ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.platform_ai_key IS 'Chave OpenAI da plataforma, cifrada. Sem políticas: acesso apenas pelo servidor após checar super_admin.';