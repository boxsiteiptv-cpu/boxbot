CREATE OR REPLACE FUNCTION public.topup_plan_credits_once(
  _company_id uuid,
  _plan_slug text,
  _reference text,
  _resetam_em timestamptz DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _qtd integer;
  _novo integer;
  _intervalo text;
  _locked_company_id uuid;
BEGIN
  IF _reference IS NULL OR btrim(_reference) = '' THEN
    RAISE EXCEPTION 'Referência de pagamento obrigatória';
  END IF;

  SELECT id INTO _locked_company_id
  FROM public.company
  WHERE id = _company_id
  FOR UPDATE;

  IF _locked_company_id IS NULL THEN
    RAISE EXCEPTION 'Empresa não encontrada';
  END IF;

  SELECT creditos_saldo INTO _novo
  FROM public.company
  WHERE id = _company_id;

  IF EXISTS (
    SELECT 1
    FROM public.credit_ledger
    WHERE company_id = _company_id
      AND motivo = 'plan_topup'
      AND ref = _reference
  ) THEN
    RETURN _novo;
  END IF;

  SELECT creditos_mensais, intervalo
  INTO _qtd, _intervalo
  FROM public.plan
  WHERE slug = _plan_slug AND ativo = true;

  IF _qtd IS NULL THEN
    RAISE EXCEPTION 'Plano não encontrado ou inativo';
  END IF;

  UPDATE public.company
  SET creditos_saldo = _qtd,
      creditos_origem = 'plano',
      creditos_resetam_em = COALESCE(
        _resetam_em,
        CASE _intervalo
          WHEN 'semester' THEN now() + interval '6 months'
          WHEN 'year' THEN now() + interval '1 year'
          ELSE now() + interval '1 month'
        END
      )
  WHERE id = _company_id
  RETURNING creditos_saldo INTO _novo;

  INSERT INTO public.credit_ledger(company_id, delta, saldo_apos, motivo, ref)
  VALUES (_company_id, _qtd, _novo, 'plan_topup', _reference);

  RETURN _novo;
END
$function$;

REVOKE ALL ON FUNCTION public.topup_plan_credits_once(uuid, text, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.topup_plan_credits_once(uuid, text, text, timestamptz) TO service_role;