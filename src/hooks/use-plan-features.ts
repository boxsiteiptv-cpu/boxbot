import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouteContext } from "@tanstack/react-router";
import { getPlanUsage } from "@/lib/plan.functions";
import { planUsageLimits } from "@/lib/plan-usage";
import { featuresFor, normalizePlanSlug, type PlanFeatures, type PlanSlug } from "@/lib/plan-features";

export type PlanUsageState = {
  loading: boolean;
  slug: PlanSlug;
  planName: string;
  features: PlanFeatures;
  limites: { instancias: number; usuarios: number; contatos: number; mensagens: number };
  usage: { instancias: number; usuarios: number; contatos: number; mensagens: number };
  refresh: () => Promise<void>;
};

export function usePlanFeatures(): PlanUsageState {
  const companyId = useRouteContext({ from: "/app" }).company?.id;
  const fetcher = useServerFn(getPlanUsage);
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<{ plan: any; usage: any } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const r = await fetcher({ data: { companyId } });
      setState(r);
    } catch {
      setState(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); /* eslint-disable-next-line */ }, [companyId]);

  const slug = normalizePlanSlug(state?.plan?.slug);
  return {
    loading,
    slug,
    planName: state?.plan?.nome || "Mensal",
    features: featuresFor(slug),
    limites: planUsageLimits(state?.plan?.limites),
    usage: state?.usage || { instancias: 0, usuarios: 0, contatos: 0, mensagens: 0 },
    refresh: load,
  };
}
