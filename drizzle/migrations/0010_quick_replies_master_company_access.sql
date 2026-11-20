DROP POLICY IF EXISTS "users read own templates" ON public.message_template;
DROP POLICY IF EXISTS "users create own templates" ON public.message_template;
DROP POLICY IF EXISTS "users update own templates" ON public.message_template;
DROP POLICY IF EXISTS "users delete own templates" ON public.message_template;

CREATE POLICY "users read own templates"
ON public.message_template
FOR SELECT
TO authenticated
USING ((public.has_company_access(company_id) OR public.is_super_admin()) AND user_id = auth.uid());

CREATE POLICY "users create own templates"
ON public.message_template
FOR INSERT
TO authenticated
WITH CHECK ((public.has_company_access(company_id) OR public.is_super_admin()) AND user_id = auth.uid());

CREATE POLICY "users update own templates"
ON public.message_template
FOR UPDATE
TO authenticated
USING ((public.has_company_access(company_id) OR public.is_super_admin()) AND user_id = auth.uid())
WITH CHECK ((public.has_company_access(company_id) OR public.is_super_admin()) AND user_id = auth.uid());

CREATE POLICY "users delete own templates"
ON public.message_template
FOR DELETE
TO authenticated
USING ((public.has_company_access(company_id) OR public.is_super_admin()) AND user_id = auth.uid());