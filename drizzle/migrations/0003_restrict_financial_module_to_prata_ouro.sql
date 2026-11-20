CREATE OR REPLACE FUNCTION public.fin_enable_for_company(_company_id uuid, _enable boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _plan_slug text;
BEGIN
  IF NOT public.has_company_role(_company_id, ARRAY['owner','admin']) THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  IF _enable THEN
    SELECT COALESCE(
      (
        SELECT p.slug
        FROM public.subscription s
        JOIN public.plan p ON p.id = s.plan_id
        WHERE s.company_id = _company_id
          AND s.status IN ('active', 'trialing', 'past_due')
        ORDER BY s.created_at DESC
        LIMIT 1
      ),
      (SELECT c.selected_plan_slug FROM public.company c WHERE c.id = _company_id)
    ) INTO _plan_slug;

    IF COALESCE(_plan_slug, '') NOT IN ('prata', 'ouro') THEN
      RAISE EXCEPTION 'Disponível nos planos Prata semestral e Ouro anual';
    END IF;
  END IF;

  UPDATE public.company SET financeiro_ativo = _enable WHERE id = _company_id;
  IF _enable THEN PERFORM public.seed_fin_categorias(_company_id); END IF;
END
$function$;