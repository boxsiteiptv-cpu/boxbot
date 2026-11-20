ALTER TABLE public.message_template
DROP CONSTRAINT message_template_company_id_atalho_key;

ALTER TABLE public.message_template
ADD CONSTRAINT message_template_company_user_atalho_key UNIQUE (company_id, user_id, atalho);