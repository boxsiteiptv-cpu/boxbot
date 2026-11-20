alter table public.plan drop constraint plan_intervalo_check;
alter table public.plan add constraint plan_intervalo_check check (intervalo in ('month', 'semester', 'year'));