ALTER TABLE public.agent_config
  ADD COLUMN IF NOT EXISTS prompt_personalizado text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS usar_prompt_personalizado boolean NOT NULL DEFAULT false;