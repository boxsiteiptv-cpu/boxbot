CREATE TABLE public.gestor_tec_pro_connections (
 company_id uuid PRIMARY KEY REFERENCES public.company(id) ON DELETE CASCADE,
 key_ciphertext text NOT NULL,
 device_id uuid NOT NULL DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.gestor_tec_pro_connections FROM anon, authenticated;
GRANT SELECT (company_id, created_at, updated_at) ON public.gestor_tec_pro_connections TO authenticated;
GRANT ALL ON public.gestor_tec_pro_connections TO service_role;
ALTER TABLE public.gestor_tec_pro_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY gestor_tec_pro_metadata_read ON public.gestor_tec_pro_connections FOR SELECT TO authenticated
USING (company_id IN (SELECT company_id FROM public.company_user WHERE user_id = (SELECT auth.uid()) AND ativo = true AND role IN ('owner', 'admin')) OR (SELECT public.is_super_admin()));