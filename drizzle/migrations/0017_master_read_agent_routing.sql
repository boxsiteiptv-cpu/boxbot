DROP POLICY IF EXISTS "specialist read" ON public.agent_specialist;
CREATE POLICY "specialist read"
ON public.agent_specialist
FOR SELECT
TO authenticated
USING (public.has_company_access(company_id) OR public.is_super_admin());

DROP POLICY IF EXISTS "route read" ON public.conversation_route;
CREATE POLICY "route read"
ON public.conversation_route
FOR SELECT
TO authenticated
USING (public.has_company_access(company_id) OR public.is_super_admin());