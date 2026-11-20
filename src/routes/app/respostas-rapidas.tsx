import { createFileRoute } from "@tanstack/react-router";
import { brand } from "@/config/brand";
import { TemplatesTab } from "@/components/config/templates-tab";

export const Route = createFileRoute("/app/respostas-rapidas")({
  head: () => ({
    meta: [
      { title: `${brand.name} — Respostas rápidas` },
      { name: "description", content: "Cadastre e gerencie suas respostas rápidas pessoais para usar no atendimento da Boxbot." },
      { property: "og:title", content: `${brand.name} — Respostas rápidas` },
      { property: "og:description", content: "Cadastre e gerencie suas respostas rápidas pessoais para usar no atendimento da Boxbot." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QuickRepliesPage,
});

function QuickRepliesPage() {
  const { company } = Route.useRouteContext();
  if (!company) return null;
  return <TemplatesTab companyId={company.id} />;
}
