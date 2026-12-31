CREATE OR REPLACE FUNCTION public.tg_sync_profile_email()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  INSERT INTO public.profiles (user_id, email)
  VALUES (NEW.id, NEW.email)
  ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tg_sync_profile_email() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS boxbot_sync_profile_email ON auth.users;
CREATE TRIGGER boxbot_sync_profile_email
AFTER INSERT OR UPDATE OF email ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.tg_sync_profile_email();

-- Logins sem vínculo com empresa, sem empresa criada e sem papel Master.
CREATE OR REPLACE FUNCTION public.accounts_without_company()
RETURNS TABLE (user_id uuid, email text, created_at timestamptz, pode_excluir boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT u.id, u.email::text, u.created_at,
    NOT (
      EXISTS (SELECT 1 FROM public.mensagens t WHERE t.user_id = u.id)
      OR EXISTS (SELECT 1 FROM public.crm_cards t WHERE t.user_id = u.id)
      OR EXISTS (SELECT 1 FROM public.agent_config t WHERE t.user_id = u.id)
      OR EXISTS (SELECT 1 FROM public.whatsapp_instances t WHERE t.user_id = u.id)
      OR EXISTS (SELECT 1 FROM public.contact_pause t WHERE t.user_id = u.id)
    )
  FROM auth.users u
  WHERE NOT EXISTS (SELECT 1 FROM public.company_user cu WHERE cu.user_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM public.company c WHERE c.created_by = u.id)
    AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id)
  ORDER BY u.created_at DESC, u.id
$$;
REVOKE ALL ON FUNCTION public.accounts_without_company() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accounts_without_company() TO service_role;