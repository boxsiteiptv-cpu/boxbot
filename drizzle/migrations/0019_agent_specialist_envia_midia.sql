ALTER TABLE public.agent_specialist ADD COLUMN IF NOT EXISTS envia_midia boolean NOT NULL DEFAULT false;
UPDATE public.agent_specialist SET envia_midia = true
WHERE company_id = 'ff39dbe8-acc9-427b-aa33-e9e09e22b46b' AND nome ILIKE 'AGENTE 10%';