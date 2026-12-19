CREATE TABLE public.external_api_connections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL REFERENCES public.company(id) ON DELETE CASCADE,
 nome text NOT NULL,
 url text NOT NULL,
 auth_type text NOT NULL,
 header_name text NOT NULL DEFAULT 'X-API-Key',
 key_ciphertext text,
 trigger_terms text[] NOT NULL,
 phone_param text NOT NULL,
 response_root text NOT NULL DEFAULT 'data',
 response_phone_path text NOT NULL,
 response_fields jsonb NOT NULL,
 approved boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX external_api_connections_company_idx ON public.external_api_connections(company_id, created_at DESC);
REVOKE ALL ON public.external_api_connections FROM anon, authenticated;
GRANT SELECT (id, company_id, nome, url, auth_type, header_name, trigger_terms, phone_param, response_root, response_phone_path, response_fields, approved, created_at, updated_at) ON public.external_api_connections TO authenticated;
GRANT ALL ON public.external_api_connections TO service_role;
ALTER TABLE public.external_api_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY external_api_metadata_read ON public.external_api_connections FOR SELECT TO authenticated
USING (company_id IN (SELECT company_id FROM public.company_user WHERE user_id = (SELECT auth.uid()) AND ativo AND role IN ('owner','admin')) OR (SELECT public.is_super_admin()));