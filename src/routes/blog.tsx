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
  {
    title: "Como organizar o atendimento pelo WhatsApp com um CRM",
    content: "Quando as conversas ficam espalhadas entre celulares e grupos, acompanhar cada oportunidade se torna difícil. Um CRM ajuda a reunir contatos, histórico e próximos passos em um só lugar. Organize o funil em etapas claras, como novo contato, em atendimento, proposta enviada e concluído. Assim, a equipe sabe o que fazer em seguida e consegue retomar uma conversa com contexto.",
  },
  {
    title: "Como distribuir conversas entre a equipe sem perder mensagens",
    content: "Defina quem atende cada tipo de solicitação e como uma conversa deve ser transferida. Registre o responsável e o motivo do encaminhamento para que o cliente não precise repetir tudo. Também vale combinar prazos de resposta e revisar diariamente as conversas sem responsável. Com uma caixa de entrada compartilhada e regras simples, o time reduz duplicidade e evita que mensagens fiquem esquecidas.",
  },
  {
    title: "Atendimento automático no WhatsApp: o que automatizar primeiro",
    content: "Comece pelas tarefas repetitivas e previsíveis: informar horário de funcionamento, explicar serviços, coletar dados iniciais e direcionar o cliente ao setor certo. Mantenha uma opção de atendimento humano para dúvidas delicadas ou fora do padrão. Antes de automatizar, escreva respostas claras e confirme que as informações estão atualizadas. A automação funciona melhor quando facilita o primeiro contato e deixa a equipe disponível para casos que exigem atenção.",
  },
  {
    title: "Como acompanhar o histórico de cada cliente em um só lugar",
    content: "Um histórico útil reúne mensagens, pedidos, preferências e decisões importantes sem exigir que alguém procure em várias conversas. Vincule cada atendimento ao contato correto e registre notas objetivas depois de uma ligação ou negociação. Evite guardar informações desnecessárias e mantenha os dados acessíveis apenas a quem precisa deles. Com esse contexto, qualquer pessoa autorizada da equipe pode continuar o atendimento com mais segurança.",
  },
  {
    title: "Como reduzir o tempo de resposta no atendimento",
    content: "O primeiro passo é descobrir onde a fila se forma. Acompanhe o intervalo entre a chegada da mensagem e a primeira resposta, além dos horários de maior movimento. Prepare respostas para perguntas frequentes, distribua as conversas com critérios claros e avise quando uma solicitação foi recebida. Se a equipe estiver ocupada, uma confirmação honesta com previsão de retorno ajuda a alinhar expectativas sem prometer um prazo que não pode cumprir.",
  },
  {
    title: "Funil de vendas pelo WhatsApp: como acompanhar cada oportunidade",
    content: "Um funil simples mostra em que ponto cada oportunidade está e qual ação deve acontecer depois. Crie etapas que correspondam ao seu processo, por exemplo: contato recebido, necessidade identificada, proposta enviada e venda concluída. Atualize a etapa após cada avanço e registre o próximo contato combinado. Revise oportunidades paradas com frequência para fazer um acompanhamento oportuno, respeitando o interesse e a disponibilidade do cliente.",
  },
  {
    title: "Como usar etiquetas e filtros para organizar contatos",
    content: "Etiquetas ajudam a encontrar grupos de contatos por contexto, como produto de interesse, origem do contato ou etapa do relacionamento. Escolha nomes curtos e mantenha um padrão para que toda a equipe use os mesmos critérios. Filtros permitem combinar essas etiquetas com responsável, período ou status e localizar rapidamente o que precisa de atenção. Revise os marcadores de tempos em tempos e remova os que deixaram de ser úteis.",
  },
  {
    title: "Métricas de atendimento: o que acompanhar no CRM",
    content: "Acompanhe indicadores que ajudem a tomar decisões: tempo até a primeira resposta, conversas em aberto, oportunidades que avançaram no funil e motivos de perda. Analise os números por período e considere o volume de mensagens e o tamanho da equipe. Uma métrica isolada não explica toda a experiência; combine dados com a leitura de conversas e o retorno dos clientes. Use os resultados para testar melhorias e verificar se elas ajudaram.",
  },
  {
    title: "Como padronizar respostas sem deixar o atendimento impessoal",
    content: "Crie modelos para perguntas comuns, mas deixe espaço para adaptar a mensagem ao que a pessoa realmente pediu. Escreva de forma direta, use o nome quando for apropriado e evite enviar blocos longos sem contexto. Uma boa resposta padrão informa o essencial e indica o próximo passo. Revise os modelos com a equipe e atualize preços, horários e políticas sempre que houver mudança.",
  },
  {
    title: "Como fazer follow-up pelo WhatsApp sem ser inconveniente",
    content: "Um bom follow-up retoma uma conversa com contexto e oferece uma ajuda concreta. Combine o momento do retorno quando possível, mencione o assunto tratado e pergunte se a pessoa ainda precisa de apoio. Se não houver resposta, evite insistir em sequência: respeite a preferência do contato e encerre os lembretes quando ele pedir. Registre o próximo passo no CRM para que a equipe acompanhe sem repetir mensagens.",
  },
  {
    title: "Como integrar marketing, vendas e suporte no mesmo fluxo",
    content: "A integração começa com informações compartilhadas e definições claras sobre a passagem de cada contato entre áreas. Marketing registra a origem e o interesse; vendas atualiza a oportunidade e o resultado; suporte anota a solução e os próximos cuidados. Combine quais dados precisam acompanhar o cliente e quem é responsável por cada etapa. Um histórico comum evita que a pessoa repita informações e ajuda a equipe a oferecer uma experiência mais consistente.",
  },
  {
    title: "Erros comuns ao atender clientes pelo WhatsApp — e como evitá-los",
    content: "Entre os problemas mais frequentes estão demorar sem avisar, responder sem ler o contexto, usar mensagens genéricas para situações específicas e deixar de registrar o que foi combinado. Também é arriscado prometer condições que não foram confirmadas ou insistir depois que o contato pediu para parar. Estabeleça um processo de atendimento, confira as informações antes de enviar e mantenha o histórico organizado para corrigir esses pontos no dia a dia.",
  },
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
                key={topic.title}
                className="group flex min-h-48 flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/40 sm:p-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
                    Guia {String(index + 1).padStart(2, "0")}
                  </span>
                  <MessageSquareText className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
                </div>
                <h2 className="mt-5 font-display text-lg font-bold leading-snug tracking-tight sm:text-xl">
                  {topic.title}
                </h2>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                  {topic.content}
                </p>
                <div className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary">
                  Guia prático <ArrowRight className="size-4" />
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
