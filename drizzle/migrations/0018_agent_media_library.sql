CREATE TABLE public.agent_media_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company_id uuid NOT NULL REFERENCES public.company(id) ON DELETE CASCADE,
 created_by uuid NOT NULL,
 nome text NOT NULL,
 quando_enviar text NOT NULL,
 storage_path text NOT NULL UNIQUE,
 file_name text NOT NULL,
 media_type text NOT NULL,
 mime_type text NOT NULL,
 size_bytes bigint NOT NULL,
 ativo boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_media_items TO authenticated;
GRANT ALL ON public.agent_media_items TO service_role;
ALTER TABLE public.agent_media_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "agent media read" ON public.agent_media_items FOR SELECT TO authenticated USING (public.has_company_access(company_id) OR (select public.is_super_admin()));
CREATE POLICY "agent media insert" ON public.agent_media_items FOR INSERT TO authenticated WITH CHECK ((public.has_company_role(company_id, ARRAY['owner','admin']) OR (select public.is_super_admin())) AND created_by = (select auth.uid()));
CREATE POLICY "agent media update" ON public.agent_media_items FOR UPDATE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','admin']) OR (select public.is_super_admin())) WITH CHECK (public.has_company_role(company_id, ARRAY['owner','admin']) OR (select public.is_super_admin()));
CREATE POLICY "agent media delete" ON public.agent_media_items FOR DELETE TO authenticated USING (public.has_company_role(company_id, ARRAY['owner','admin']) OR (select public.is_super_admin()));
CREATE INDEX agent_media_items_company_created_idx ON public.agent_media_items(company_id, created_at DESC, id DESC);
CREATE TRIGGER agent_media_items_updated BEFORE UPDATE ON public.agent_media_items FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
CREATE POLICY "agent media storage read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'agent-media' AND EXISTS (SELECT 1 FROM public.company c WHERE c.id::text = (storage.foldername(storage.objects.name))[1] AND (public.has_company_access(c.id) OR (select public.is_super_admin()))));
CREATE POLICY "agent media storage insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'agent-media' AND EXISTS (SELECT 1 FROM public.company c WHERE c.id::text = (storage.foldername(storage.objects.name))[1] AND (public.has_company_role(c.id, ARRAY['owner','admin']) OR (select public.is_super_admin()))));
CREATE POLICY "agent media storage delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'agent-media' AND EXISTS (SELECT 1 FROM public.company c WHERE c.id::text = (storage.foldername(storage.objects.name))[1] AND (public.has_company_role(c.id, ARRAY['owner','admin']) OR (select public.is_super_admin()))));