ALTER TABLE public.whatsapp_instances
  ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS label text,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

UPDATE public.whatsapp_instances SET id = gen_random_uuid() WHERE id IS NULL;

ALTER TABLE public.whatsapp_instances
  ALTER COLUMN id SET NOT NULL;

ALTER TABLE public.whatsapp_instances
  DROP CONSTRAINT IF EXISTS whatsapp_instances_pkey,
  DROP CONSTRAINT IF EXISTS whatsapp_instances_company_unique;

ALTER TABLE public.whatsapp_instances
  ADD CONSTRAINT whatsapp_instances_pkey PRIMARY KEY (id);

CREATE INDEX IF NOT EXISTS whatsapp_instances_company_created_idx
  ON public.whatsapp_instances (company_id, created_at ASC);

ALTER TABLE public.mensagens
  ADD COLUMN IF NOT EXISTS instance_name text;