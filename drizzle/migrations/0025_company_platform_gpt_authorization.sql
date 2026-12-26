CREATE TABLE public.company_platform_gpt_access (
 company_id uuid PRIMARY KEY REFERENCES public.company(id) ON DELETE CASCADE,
 enabled boolean NOT NULL DEFAULT false,
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.company_platform_gpt_access FROM anon, authenticated;
GRANT ALL ON public.company_platform_gpt_access TO service_role;
ALTER TABLE public.company_platform_gpt_access ENABLE ROW LEVEL SECURITY;