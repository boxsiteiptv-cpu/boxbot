CREATE OR REPLACE FUNCTION public.delete_company_contact(_company_id uuid, _numero text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _card_id uuid;
BEGIN
  IF auth.uid() IS NULL OR (
    NOT public.is_super_admin() AND NOT EXISTS (
      SELECT 1
      FROM public.company_user cu
      WHERE cu.user_id = auth.uid()
        AND cu.company_id = _company_id
        AND cu.ativo = true
    )
  ) THEN
    RAISE EXCEPTION 'Você não tem acesso a esta empresa.';
  END IF;

  IF _company_id IS NULL OR length(regexp_replace(coalesce(_numero, ''), '\D', '', 'g')) < 8 THEN
    RAISE EXCEPTION 'Contato inválido.';
  END IF;

  SELECT id INTO _card_id
  FROM public.crm_cards
  WHERE company_id = _company_id AND numero = _numero;

  IF _card_id IS NOT NULL THEN
    DELETE FROM public.agendamento
    WHERE company_id = _company_id AND card_id = _card_id;

    DELETE FROM public.lead_nota
    WHERE company_id = _company_id AND card_id = _card_id;

    DELETE FROM public.lead_evento
    WHERE company_id = _company_id AND card_id = _card_id;
  END IF;

  DELETE FROM public.mensagens
  WHERE company_id = _company_id AND numero = _numero;

  DELETE FROM public.contact_pause
  WHERE company_id = _company_id AND numero = _numero;

  DELETE FROM public.conversation_route
  WHERE company_id = _company_id AND numero = _numero;

  DELETE FROM public.csat_response
  WHERE company_id = _company_id AND numero = _numero;

  DELETE FROM public.app_outbound_echo
  WHERE company_id = _company_id AND numero = _numero;

  DELETE FROM public.crm_cards
  WHERE company_id = _company_id AND numero = _numero;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_company_contact(uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.delete_company_contact(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.delete_company_contact(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_company_contact(uuid, text) TO service_role;