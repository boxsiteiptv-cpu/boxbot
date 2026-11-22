CREATE OR REPLACE FUNCTION public.delete_company_permanently(_company_id uuid, _company_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _nome text;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  SELECT c.nome INTO _nome
  FROM public.company AS c
  WHERE c.id = _company_id
  FOR UPDATE;

  IF _nome IS NULL THEN
    RAISE EXCEPTION 'Empresa não encontrada';
  END IF;

  IF btrim(_company_name) <> _nome THEN
    RAISE EXCEPTION 'O nome digitado não confere com a empresa';
  END IF;

  DELETE FROM public.webhook_delivery_log WHERE company_id = _company_id;
  DELETE FROM public.webhook_endpoint WHERE company_id = _company_id;
  DELETE FROM public.app_outbound_echo WHERE company_id = _company_id;
  DELETE FROM public.lead_nota WHERE company_id = _company_id;
  DELETE FROM public.lead_evento WHERE company_id = _company_id;
  DELETE FROM public.agendamento WHERE company_id = _company_id;
  DELETE FROM public.campaign_target WHERE company_id = _company_id;
  DELETE FROM public.campaign WHERE company_id = _company_id;
  DELETE FROM public.fin_lancamento WHERE company_id = _company_id;
  DELETE FROM public.fin_categoria WHERE company_id = _company_id;
  DELETE FROM public.credit_ledger WHERE company_id = _company_id;
  DELETE FROM public.conversation_route WHERE company_id = _company_id;
  DELETE FROM public.contact_pause WHERE company_id = _company_id;
  DELETE FROM public.csat_response WHERE company_id = _company_id;
  DELETE FROM public.mensagens WHERE company_id = _company_id;
  DELETE FROM public.message_template WHERE company_id = _company_id;
  DELETE FROM public.api_token WHERE company_id = _company_id;
  DELETE FROM public.google_integration WHERE company_id = _company_id;
  DELETE FROM public.agent_specialist WHERE company_id = _company_id;
  DELETE FROM public.agent_config WHERE company_id = _company_id;
  DELETE FROM public.produto WHERE company_id = _company_id;
  DELETE FROM public.company_billing WHERE company_id = _company_id;
  DELETE FROM public.company_user WHERE company_id = _company_id;
  DELETE FROM public.subscription WHERE company_id = _company_id;
  DELETE FROM public.whatsapp_instances WHERE company_id = _company_id;
  DELETE FROM public.crm_cards WHERE company_id = _company_id;
  DELETE FROM public.crm_stage WHERE company_id = _company_id;
  DELETE FROM public.audit_log WHERE company_id = _company_id;
  DELETE FROM public.billing_event_log WHERE matched_company_id = _company_id;
  DELETE FROM public.company WHERE id = _company_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_company_permanently(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_company_permanently(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_company_permanently(uuid, text) TO service_role;