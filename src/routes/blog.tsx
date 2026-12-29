import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BookOpen, MessageSquareText } from "lucide-react";
import { brand } from "@/config/brand";

export const Route = createFileRoute("/blog")({
  head: () => ({
    meta: [
      { title: `Blog — ${brand.name}` },
      {
        name: "description",
        content: "Conteúdos práticos sobre atendimento pelo WhatsApp, CRM, vendas e organização de equipes.",
      },
      { property: "og:title", content: `Blog — ${brand.name}` },
      {
        property: "og:description",
        content: "Aprenda a organizar conversas, acompanhar oportunidades e melhorar seu atendimento pelo WhatsApp.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BlogPage,
});

const topics = [
  "Como organizar o atendimento pelo WhatsApp com um CRM",
  "Como distribuir conversas entre a equipe sem perder mensagens",
  "Atendimento automático no WhatsApp: o que automatizar primeiro",
  "Como acompanhar o histórico de cada cliente em um só lugar",
  "Como reduzir o tempo de resposta no atendimento",
  "Funil de vendas pelo WhatsApp: como acompanhar cada oportunidade",
  "Como usar etiquetas e filtros para organizar contatos",
  "Métricas de atendimento: o que acompanhar no CRM",
  "Como padronizar respostas sem deixar o atendimento impessoal",
  "Como fazer follow-up pelo WhatsApp sem ser inconveniente",
  "Como integrar marketing, vendas e suporte no mesmo fluxo",
  "Erros comuns ao atender clientes pelo WhatsApp — e como evitá-los",
];

function BlogPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 md:px-8">
          <Link to="/" className="font-display text-lg font-extrabold tracking-tight hover:text-primary transition-colors">
            {brand.name}
          </Link>
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="size-4" /> Voltar ao início
          </Link>
        </div>
      </header>

      <section className="px-5 pb-16 pt-14 md:px-8 md:pb-24 md:pt-20">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3.5 py-1.5 text-xs font-semibold text-primary">
              <BookOpen className="size-4" /> Blog {brand.name}
            </div>
            <h1 className="font-display mt-6 text-4xl font-black leading-tight tracking-tight sm:text-5xl md:text-6xl">
              Ideias para melhorar seu <span className="text-primary">atendimento</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Guias práticos para organizar conversas, apoiar sua equipe e acompanhar oportunidades pelo WhatsApp e pelo CRM.
            </p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {topics.map((topic, index) => (
              <article
                key={topic}
                className="group flex min-h-48 flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/40 sm:p-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
                    Guia {String(index + 1).padStart(2, "0")}
                  </span>
                  <MessageSquareText className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
                </div>
                <h2 className="mt-5 flex-1 font-display text-lg font-bold leading-snug tracking-tight sm:text-xl">
                  {topic}
                </h2>
                <div className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary">
                  Em breve <ArrowRight className="size-4" />
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
