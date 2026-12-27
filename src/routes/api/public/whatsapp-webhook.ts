import { createFileRoute } from "@tanstack/react-router";
import { typingDelayMs } from "@/lib/response-speed";
import { extractWhatsappContent, type DocumentAttachment } from "@/lib/whatsapp-document";
import { acknowledgeAttachment } from "@/lib/attachment-reply";
import { ATTACHMENT_SAFETY } from "@/lib/attachment-input";
import type { ChatMsg } from "@/lib/lovable-ai.server";
import { buildMediaPrompt, extractMediaTags, mediaEchoText, mediaKindFromMime, mediaSentText, type SendableMedia } from "@/lib/agent-media-send";

export const Route = createFileRoute("/api/public/whatsapp-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const startedAt = Date.now();
        try {
          const payload: any = await request.json().catch(() => ({}));
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { evoSendText, evoSendPresence, evoMarkRead, evoFindLid } = await import("@/lib/evolution.server");
          const { presenceTargets, readReceiptJids } = await import("@/lib/whatsapp-jid");
          const { lovableAiChat, AttachmentAiError } = await import("@/lib/lovable-ai.server");
          const { buildSystemPrompt, parseAiOutput } = await import("@/lib/ai-prompt");
          const { calculatePauseUntil } = await import("@/lib/ia-pause");

          const event: string | undefined = payload?.event;
          const instanceName: string | undefined =
            payload?.instance || payload?.instanceName || payload?.data?.instance;

          if (!instanceName) return new Response("ok", { status: 200 });
          if (event && event !== "messages.upsert" && event !== "MESSAGES_UPSERT") {
            return new Response("ignored", { status: 200 });
          }

          const data = payload?.data ?? payload;
          const key = data?.key ?? {};
          const fromMe: boolean = !!key.fromMe;
          const whatsappMessageId: string | null = typeof key.id === "string" && key.id.trim() ? key.id.trim() : null;
          const remoteJid: string = key.remoteJid || "";
          if (!remoteJid) return new Response("no jid", { status: 200 });
          if (remoteJid.endsWith("@g.us")) return new Response("group", { status: 200 });

          const number = remoteJid.split("@")[0];
          const typingTargets = presenceTargets({ ...key, senderLid: key.senderLid ?? data?.senderLid }, number);
          const pushName: string | undefined = data?.pushName;
          const { text, attachment } = extractWhatsappContent(data?.message);
          // Mensagens próprias sem texto também pausam: podem ser áudio, imagem ou documento do atendente.

          const suppliedToken = new URL(request.url).searchParams.get("t") || request.headers.get("x-webhook-token") || "";
          const { data: inst } = await (supabaseAdmin as any)
            .from("whatsapp_instances")
            .select("company_id, user_id, instance_name, webhook_token")
            .eq("instance_name", instanceName)
            .maybeSingle();
          if (!inst) return new Response("unknown instance", { status: 200 });
          if (!suppliedToken || suppliedToken !== (inst as any).webhook_token) {
            return new Response("invalid webhook", { status: 401 });
          }
          const companyId = (inst as any).company_id as string;
          const userId = (inst as any).user_id as string;

          // O eco de mensagens enviadas pela plataforma não é atendimento humano.
          // Qualquer outra mensagem própria veio do WhatsApp de um atendente e pausa a IA na hora.
          if (fromMe) {
            const { consumeAppOutboundEcho } = await import("@/lib/app-outbound.server");
            if (await consumeAppOutboundEcho(supabaseAdmin, companyId, number, text)) {
              return new Response("app-message", { status: 200 });
            }
            // Mídia enviada pelo agente volta sem o texto original; é reconhecida pelo tipo.
            if (attachment && await consumeAppOutboundEcho(supabaseAdmin, companyId, number, mediaEchoText(mediaKindFromMime(attachment.mime)))) {
              return new Response("app-media", { status: 200 });
            }

            const { data: pauseCfg } = await supabaseAdmin
              .from("agent_config")
              .select("tempo_pausa_minutos")
              .eq("company_id", companyId)
              .maybeSingle();
            const { error } = await supabaseAdmin
              .from("contact_pause")
              .upsert(
                {
                  company_id: companyId,
                  user_id: userId,
                  numero: number,
                  pausado: true,
                  pausado_ate: calculatePauseUntil(pauseCfg?.tempo_pausa_minutos),
                },
                { onConflict: "company_id,numero" },
              );
            if (error) throw new Error(`Falha ao pausar para atendimento humano: ${error.message}`);
            return new Response("paused-human", { status: 200 });
          }

          if (!text || !text.trim()) return new Response("no text", { status: 200 });

          if (whatsappMessageId) {
            const { data: duplicate } = await (supabaseAdmin as any)
              .from("mensagens")
              .select("id")
              .eq("company_id", companyId)
              .eq("whatsapp_message_id", whatsappMessageId)
              .maybeSingle();
            if (duplicate) return new Response("duplicate", { status: 200 });
          }

          const insertedAt = new Date().toISOString();
          const { data: inserted, error: insertError } = await (supabaseAdmin as any)
            .from("mensagens")
            .insert({
              company_id: companyId,
              user_id: userId,
              numero: number,
              contato_nome: pushName ?? null,
              direcao: "entrada",
              autor: "contato",
              texto: text,
              ...(attachment ? { anexo: attachment } : {}),
              whatsapp_message_id: whatsappMessageId,
              instance_name: instanceName,
              created_at: insertedAt,
            })
            .select("id, created_at")
            .maybeSingle();
          if (insertError || !inserted) throw new Error("Não foi possível registrar a mensagem recebida.");
          const myCreatedAt = inserted?.created_at || insertedAt;

          // Dispara webhooks externos (best-effort, não bloqueia)
          try {
            const { emitWebhook } = await import("@/lib/webhooks.server");
            void emitWebhook(companyId, "message.received", {
              numero: number, contato_nome: pushName ?? null, texto: text, message_id: inserted?.id,
            });
          } catch {}

          let savedAttachment: DocumentAttachment | null = null;
          if (attachment) {
            const { saveWhatsappAttachment } = await import("@/lib/whatsapp-document.server");
            const saved = await saveWhatsappAttachment(supabaseAdmin, companyId, inserted.id, instanceName, data, attachment);
            const { error: attachmentError } = await supabaseAdmin.from("mensagens").update({ anexo: saved as any }).eq("id", inserted.id).eq("company_id", companyId);
            if (attachmentError) throw new Error("Não foi possível registrar o anexo recebido.");
            savedAttachment = saved;
          }

          // Captura UTM da primeira mensagem do contato (padrão [utm:source/medium/campaign])
          try {
            const utmMatch = text.match(/\[utm:([^/\]]*)\/([^/\]]*)\/([^\]]*)\]/i);
            if (utmMatch) {
              const [, s, m, c] = utmMatch;
              await (supabaseAdmin as any).from("crm_cards").update({
                utm_source: s || null, utm_medium: m || null, utm_campaign: c || null,
              }).eq("company_id", companyId).eq("numero", number).is("utm_source", null);
            }
          } catch {}


          // Consultas independentes saem juntas para não somar várias esperas ao atendimento.
          const [{ data: cfg }, { data: stagesRows }, { data: produtosRows }] = await Promise.all([
            supabaseAdmin
              .from("agent_config")
              .select("*")
              .eq("company_id", companyId)
              .maybeSingle(),
            supabaseAdmin
              .from("crm_stage")
              .select("id, nome, tipo, ordem")
              .eq("company_id", companyId)
              .order("ordem", { ascending: true }),
            supabaseAdmin
              .from("produto")
              .select("nome, preco, descricao, ativo, ordem")
              .eq("company_id", companyId)
              .eq("ativo", true)
              .order("ordem", { ascending: true }),
          ]);

          const lower = text.toLowerCase().trim();
          const stages = (stagesRows ?? []) as Array<{ id: string; nome: string; tipo: "normal" | "ganho" | "perda" }>;
          const produtos = (produtosRows ?? []).map((p: any) => ({
            nome: p.nome,
            preco: p.preco,
            descricao: p.descricao,
          }));

          if (isOptOutMessage(lower)) {
            await supabaseAdmin
              .from("contact_pause")
              .upsert({ company_id: companyId, user_id: userId, numero: number, pausado: true, pausado_ate: null }, { onConflict: "company_id,numero" });
            await upsertCard(supabaseAdmin, companyId, userId, number, pushName, text, stages);
            return new Response("opt-out", { status: 200 });
          }

          if (await isContactPaused(supabaseAdmin, companyId, number)) {
            await upsertCard(supabaseAdmin, companyId, userId, number, pushName, text, stages);
            return new Response("paused-contact", { status: 200 });
          }

          // Horário de atendimento: se ativo e fora do horário, manda mensagem padrão e não chama IA.
          try {
            const { isWithinBusinessHours } = await import("@/lib/business-hours");
            const horarios = (cfg as any)?.horarios_atendimento;
            if (horarios?.enabled && !isWithinBusinessHours(horarios)) {
              const msgFora =
                ((cfg as any)?.mensagem_fora_horario as string) ||
                "No momento estamos fora do horário de atendimento. Retornamos em breve.";
              // evita responder a mesma coisa em rajada: só responde se a última saída IA não foi a msg fora
              const { data: ultimaSaida } = await supabaseAdmin
                .from("mensagens")
                .select("texto, created_at")
                .eq("company_id", companyId)
                .eq("numero", number)
                .eq("direcao", "saida")
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();
              const ultimaFoiFora =
                ultimaSaida &&
                ultimaSaida.texto === msgFora &&
                Date.now() - new Date(ultimaSaida.created_at).getTime() < 6 * 60 * 60_000;
              if (!ultimaFoiFora) {
                try {
                  if (whatsappMessageId) void evoMarkRead(instanceName, readReceiptJids(key), whatsappMessageId);
                  await evoSendText(instanceName, number, msgFora);
                  await supabaseAdmin.from("mensagens").insert({
                    company_id: companyId,
                    user_id: userId,
                    numero: number,
                    contato_nome: pushName ?? null,
                    direcao: "saida",
                    autor: "ia",
                    texto: msgFora,
                  });
                } catch (e: any) {
                  console.error("[off-hours send]", e?.message);
                }
              }
              await upsertCard(supabaseAdmin, companyId, userId, number, pushName, text, stages);
              return new Response("off-hours", { status: 200 });
            }
          } catch (e: any) {
            console.error("[business-hours]", e?.message);
          }

          const replyAttachmentFailure = async (failed: DocumentAttachment) => {
            await upsertCard(supabaseAdmin, companyId, userId, number, pushName, text, stages);
            const result = await acknowledgeAttachment(failed, {
              isPaused: () => isContactPaused(supabaseAdmin, companyId, number),
              hasRecentHumanReply: async () => {
                const { data: recent, error } = await supabaseAdmin.from("mensagens")
                  .select("id").eq("company_id", companyId).eq("numero", number)
                  .eq("direcao", "saida").eq("autor", "humano")
                  .gte("created_at", new Date(Date.now() - 90_000).toISOString()).limit(1);
                if (error) throw new Error("Não foi possível verificar o atendimento humano.");
                return (recent?.length ?? 0) > 0;
              },
              throttleReason: () => getAiThrottleReason(supabaseAdmin, companyId, number),
              send: (reply) => {
                if (whatsappMessageId) void evoMarkRead(instanceName, readReceiptJids(key), whatsappMessageId);
                return evoSendText(instanceName, number, reply);
              },
              record: async (reply) => {
                const { error } = await supabaseAdmin.from("mensagens").insert({
                  company_id: companyId, user_id: userId, numero: number,
                  contato_nome: pushName ?? null, direcao: "saida", autor: "ia", texto: reply,
                });
                if (error) throw new Error("Não foi possível registrar a confirmação de recebimento.");
              },
            });
            return new Response(result, { status: 200 });
          };
          if (savedAttachment?.error || (savedAttachment && !savedAttachment.path)) {
            return await replyAttachmentFailure(savedAttachment);
          }

          const bufferSec = Math.max(0, Math.min(20, Number(cfg?.segundos_buffer ?? 8)));
          if (bufferSec > 0) {
            await new Promise((r) => setTimeout(r, bufferSec * 1000));
          }

          // A pausa pode ter sido enviada enquanto esta mensagem aguardava o buffer.
          if (await isContactPaused(supabaseAdmin, companyId, number)) {
            await upsertCard(supabaseAdmin, companyId, userId, number, pushName, text, stages);
            return new Response("paused-contact", { status: 200 });
          }

          // A IA vai cuidar desta conversa: o cliente vê os tiques azuis. Em pausa, quem lê é o atendente.
          if (whatsappMessageId) void evoMarkRead(instanceName, readReceiptJids(key), whatsappMessageId);

          const { data: newer } = await supabaseAdmin
            .from("mensagens")
            .select("id, created_at")
            .eq("company_id", companyId)
            .eq("numero", number)
            .eq("direcao", "entrada")
            .gt("created_at", myCreatedAt)
            .limit(1);
          if (newer && newer.length > 0) {
            await upsertCard(supabaseAdmin, companyId, userId, number, pushName, text, stages);
            return new Response("superseded", { status: 200 });
          }

          const { data: humanRecent } = await supabaseAdmin
            .from("mensagens")
            .select("id, created_at, autor")
            .eq("company_id", companyId)
            .eq("numero", number)
            .eq("direcao", "saida")
            .eq("autor", "humano")
            .gte("created_at", new Date(Date.now() - 90_000).toISOString())
            .limit(1);
          if (humanRecent && humanRecent.length > 0) {
            await upsertCard(supabaseAdmin, companyId, userId, number, pushName, text, stages);
            return new Response("human-active", { status: 200 });
          }

          const [{ data: histDesc }, { data: cardRow }, { data: googleIntegration }] = await Promise.all([
            supabaseAdmin
              .from("mensagens")
              .select("id,autor,direcao,texto,created_at,anexo")
              .eq("company_id", companyId)
              .eq("numero", number)
              .order("created_at", { ascending: false })
              .limit(25),
            supabaseAdmin
              .from("crm_cards")
              .select("status, nome, stage_id")
              .eq("company_id", companyId)
              .eq("numero", number)
              .maybeSingle(),
            supabaseAdmin
              .from("google_integration")
              .select("conectado")
              .eq("company_id", companyId)
              .maybeSingle(),
          ]);
          const historico = (histDesc ?? []).slice().reverse();
          const estagioAtual = cardRow?.status || stages[0]?.nome || "Conversas";
          const resumoContato = `${cardRow?.nome || pushName || "Contato"} (${number}), ${historico.length} mensagens trocadas`;

          const responderEmPartes = cfg?.responder_em_partes ?? true;
          const { routeAgent } = await import("@/lib/agent-router.server");
          const { getCompanyPlan } = await import("@/lib/plan-limits.server");
          const routeStartedAt = Date.now();
          // O cliente já vê atividade enquanto o distribuidor e a IA trabalham. A Evolution só
          // responde a esse pedido ao fim do tempo de digitação, então ele não pode ser aguardado.
          if (whatsappMessageId && !typingTargets.some((t) => t.endsWith("@lid"))) {
            const lid = await evoFindLid(instanceName, whatsappMessageId);
            if (lid) typingTargets.unshift(lid);
          }
          for (const target of typingTargets) void evoSendPresence(instanceName, target, "composing", 15000);
          const [routed, plan] = await Promise.all([
            routeAgent(supabaseAdmin, companyId, number, cfg ?? {}, historico as any),
            getCompanyPlan(companyId),
          ]);
          const routeDurationMs = Date.now() - routeStartedAt;
          // Todos os agentes conhecem e podem enviar as mídias cadastradas da própria empresa.
          let mediaItems: SendableMedia[] = [];
          try {
            const { loadSendableMedia } = await import("@/lib/agent-media-send.server");
            mediaItems = await loadSendableMedia(supabaseAdmin, companyId);
          } catch (e: any) {
            console.error("[media.load]", e?.message);
          }
          const mediaPrompt = buildMediaPrompt(mediaItems);
          const baseSystem = buildSystemPrompt(routed.cfg, {
            responderEmPartes,
            estagioAtual,
            resumoContato,
            produtos,
            stages: stages.map((s) => ({ nome: s.nome, tipo: s.tipo })),
            googleConectado: !!googleIntegration?.conectado,
          });
          const system = mediaPrompt ? `${baseSystem}\n\n${mediaPrompt}` : baseSystem;

          const messages: ChatMsg[] = [
            { role: "system", content: system },
            ...historico.map((m) => ({
              role: (m.direcao === "entrada" ? "user" : "assistant") as "user" | "assistant",
              content: m.texto,
            })),
          ];
          if (!messages.length || messages[messages.length - 1].role !== "user") {
            messages.push({ role: "user", content: text });
          }

          const pendingAttachments: Array<{ id: string; anexo: DocumentAttachment }> = [];
          for (const row of histDesc ?? []) {
            if (row.direcao === "saida") break;
            if (row.anexo) pendingAttachments.push({ id: row.id, anexo: row.anexo as unknown as DocumentAttachment });
          }
          const { allowsProvider } = await import("@/lib/plan-features");
          let providerChoice = ((cfg as any)?.ai_provider || "gemini") as string;
          let modelChoice = ((cfg as any)?.ai_model || "google/gemini-2.5-flash") as string;
          if (!allowsProvider(plan.slug, providerChoice)) {
            providerChoice = "gemini";
            modelChoice = "google/gemini-2.5-flash";
          }
          if (pendingAttachments.length) {
            try {
              // Leitura de arquivos usa Gemini (multimodal) mesmo quando a empresa escolheu outro provedor para texto.
              if (providerChoice !== "gemini") {
                providerChoice = "gemini";
                modelChoice = "google/gemini-2.5-flash";
              }
              const { loadAttachmentInputs } = await import("@/lib/attachment-input.server");
              const mediaParts = await loadAttachmentInputs(supabaseAdmin, companyId, pendingAttachments.reverse());
              messages.splice(1, 0, { role: "system", content: ATTACHMENT_SAFETY });
              messages.push({ role: "user", content: "Confira os arquivos enviados e responda à solicitação do cliente.", mediaParts });
            } catch (error) {
              const failed = pendingAttachments[0]?.anexo;
              if (failed) return await replyAttachmentFailure({ ...failed, error: error instanceof Error ? error.message : "Não consegui ler o arquivo. Envie novamente." });
              throw error;
            }
          }

          // Enforcement de créditos: cada resposta da IA consome 1 crédito.
          // Se zerou, a IA não responde — exige assinatura/recarga.
          const { data: hasCredit } = await supabaseAdmin.rpc("consume_ai_credit", {
            _company_id: companyId,
            _ref: number,
          });
          if (!hasCredit) {
            await upsertCard(supabaseAdmin, companyId, userId, number, pushName, text, stages);
            console.warn("[credits] créditos esgotados — IA não respondeu", companyId);
            return new Response("no_credits", { status: 200 });
          }
          const throttleReason = await getAiThrottleReason(supabaseAdmin, companyId, number);
          if (throttleReason) {
            await upsertCard(supabaseAdmin, companyId, userId, number, pushName, text, stages);
            console.warn("[whatsapp.safety] resposta pausada", throttleReason, companyId, number);
            return new Response(throttleReason, { status: 200 });
          }

          // The verified sender is the only customer identity accepted by the external API.
          // Keep credentials out of model inputs, saved conversation text and CRM previews.
          if (!pendingAttachments.length) {
            const { getExternalWhatsappReply } = await import("@/lib/external-api.server");
            const external = await getExternalWhatsappReply(supabaseAdmin, companyId, key, text);
            if (external) {
              for (const part of external.parts) {
                if (await isContactPaused(supabaseAdmin, companyId, number)) return new Response("paused-contact", { status: 200 });
                try {
                  for (const target of typingTargets) void evoSendPresence(instanceName, target, "composing", typingDelayMs(part));
                  await evoSendText(instanceName, external.target ?? number, part, true);
                } catch {
                  console.error("[external-api.send] Não foi possível enviar a resposta da API externa.");
                  return new Response("external-api-send-failed", { status: 200 });
                }
              }
              const safeText = external.parts.join("\n\n");
              await supabaseAdmin.from("mensagens").insert({ company_id: companyId, user_id: userId, numero: number,
                contato_nome: pushName ?? null, direcao: "saida", autor: "ia", texto: safeText });
              await upsertCard(supabaseAdmin, companyId, userId, number, pushName, safeText, stages);
              return new Response("external-api-replied", { status: 200 });
            }
          }

          // A escolha da mídia usa um modelo fixo, em paralelo com a resposta, para não depender do provedor de texto.
          const mediaSelection = mediaItems.length
            ? import("@/lib/agent-media-send.server").then((m) => m.selectMediaForConversation(mediaItems, historico))
            : Promise.resolve<SendableMedia[] | null>([]);
          let rawReply = "";
          let aiDurationMs = 0;
          const aiStartedAt = Date.now();
          try {
            rawReply = await lovableAiChat(messages, {
              provider: providerChoice,
              model: modelChoice,
              // Chave do servidor somente com autorização individual salva pelo Master.
              openaiKey: providerChoice === "openai"
                ? await (await import("@/lib/platform-ai-key.server")).resolveOpenAiKey(supabaseAdmin, (cfg as any)?.openai_api_key, companyId)
                : "",
              anthropicKey: (cfg as any)?.anthropic_api_key || "",
            });
          } catch (e: any) {
            console.error("[ai]", e?.message);
            if (pendingAttachments.length) {
              const failed = pendingAttachments[0]?.anexo;
              if (failed) {
                const response = await replyAttachmentFailure({ ...failed, error: e instanceof AttachmentAiError ? e.message : "Não consegui concluir a leitura do arquivo agora. A conferência do responsável continua necessária." });
                if (e instanceof AttachmentAiError && e.status === 403) return new Response(await response.text(), { status: 403 });
                return response;
              }
            }
          } finally {
            aiDurationMs = Date.now() - aiStartedAt;
          }

          if (!rawReply.trim() && pendingAttachments.length) {
            const failed = pendingAttachments[0]?.anexo;
            if (failed) return await replyAttachmentFailure({ ...failed, error: "O agente não retornou uma leitura do arquivo. A conferência ficará com o responsável." });
          }
          const tagged = extractMediaTags(rawReply, mediaItems);
          const selected = await mediaSelection;
          // Sem resposta do agente nada é enviado; se a escolha falhar, valem os marcadores da resposta.
          const media = { text: tagged.text, chosen: rawReply.trim() ? (selected ?? tagged.chosen) : [] };
          const { parts, stage, agendar } = parseAiOutput(media.text, stages.map((s) => ({ nome: s.nome, tipo: s.tipo })));
          const finalParts = sanitizeAiParts(responderEmPartes ? parts : [parts.join(" ")]);

          // Cria evento no Google Agenda se a IA marcou [AGENDAR: ...]
          if (agendar && googleIntegration?.conectado) {
            try {
              const { createCalendarEventForCompany } = await import("@/lib/google.server");
              await createCalendarEventForCompany(supabaseAdmin, companyId, {
                titulo: agendar.titulo,
                inicio: agendar.inicio,
                fim: agendar.fim,
                descricao: `Agendado via WhatsApp — ${pushName || number}`,
              });
            } catch (e: any) {
              console.error("[agendar]", e?.message);
            }
          }

          const sendStartedAt = Date.now();
          for (let i = 0; i < finalParts.length; i++) {
            const part = finalParts[i];
            if (!part) continue;
            try {
              const typingMs = typingDelayMs(part);
              for (const target of typingTargets) void evoSendPresence(instanceName, target, "composing", typingMs);
              await new Promise((r) => setTimeout(r, typingMs));
              // Não envia uma resposta que estava em preparação se o atendente pausou a conversa.
              if (await isContactPaused(supabaseAdmin, companyId, number)) {
                await upsertCard(supabaseAdmin, companyId, userId, number, pushName, text, stages);
                return new Response("paused-contact", { status: 200 });
              }
              await evoSendText(instanceName, number, part);
              await supabaseAdmin.from("mensagens").insert({
                company_id: companyId,
                user_id: userId,
                numero: number,
                contato_nome: pushName ?? null,
                direcao: "saida",
                autor: "ia",
                texto: part,
              });
              if (i < finalParts.length - 1) {
                await new Promise((r) => setTimeout(r, 700 + Math.floor(Math.random() * 800)));
              }
            } catch (e: any) {
              console.error("[send]", e?.message);
            }
          }

          let lastSent = finalParts[finalParts.length - 1] || "";
          for (const item of media.chosen) {
            try {
              if (await isContactPaused(supabaseAdmin, companyId, number)) break;
              const { sendAgentMedia } = await import("@/lib/agent-media-send.server");
              await sendAgentMedia(supabaseAdmin, companyId, instanceName, number, item);
              lastSent = mediaSentText(item.nome);
              await supabaseAdmin.from("mensagens").insert({
                company_id: companyId, user_id: userId, numero: number,
                contato_nome: pushName ?? null, direcao: "saida", autor: "ia", texto: lastSent,
              });
            } catch (e: any) {
              console.error("[media.send]", item.id, e?.message);
            }
          }

          await upsertCard(
            supabaseAdmin,
            companyId,
            userId,
            number,
            pushName,
            lastSent || text,
            stages,
            stage,
          );

          console.info(
            `[whatsapp.timing] total=${Date.now() - startedAt}ms buffer=${bufferSec * 1000}ms ` +
            `route=${routeDurationMs}ms ai=${aiDurationMs}ms send=${Date.now() - sendStartedAt}ms parts=${finalParts.length} media=${media.chosen.length} typing=${typingTargets.some((t) => t.endsWith("@lid")) ? "lid+phone" : "phone"} key=${Object.keys(key).join(",")}`,
          );
          return new Response("ok", { status: 200 });
        } catch (e: any) {
          console.error("[webhook]", e?.message, e?.stack);
          return new Response("error", { status: 200 });
        }
      },
      GET: async () => new Response("Boxbot webhook online", { status: 200 }),
    },
  },
});

const OPT_OUT_WORDS = ["parar", "pare", "cancelar", "sair", "remover", "descadastrar", "stop", "unsubscribe"];

function isOptOutMessage(text: string) {
  const normalized = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  return OPT_OUT_WORDS.some((word) => normalized === word || normalized.includes(` ${word} `));
}

function sanitizeAiParts(parts: string[]) {
  return parts
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((part) => (part.length > 700 ? `${part.slice(0, 697).trim()}...` : part))
    .slice(0, 2);
}

async function getAiThrottleReason(admin: any, companyId: string, numero: string): Promise<string | null> {
  const now = Date.now();
  const [contactRecent, companyRecent] = await Promise.all([
    admin
      .from("mensagens")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("numero", numero)
      .eq("direcao", "saida")
      .eq("autor", "ia")
      .gte("created_at", new Date(now - 10 * 60_000).toISOString()),
    admin
      .from("mensagens")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("direcao", "saida")
      .eq("autor", "ia")
      .gte("created_at", new Date(now - 60_000).toISOString()),
  ]);

  if ((contactRecent.count ?? 0) >= 6) return "contact-rate-limit";
  if ((companyRecent.count ?? 0) >= 20) return "company-rate-limit";
  return null;
}

async function isContactPaused(admin: any, companyId: string, numero: string) {
  const { data, error } = await admin
    .from("contact_pause")
    .select("pausado, pausado_ate")
    .eq("company_id", companyId)
    .eq("numero", numero)
    .maybeSingle();
  if (error) throw new Error(`Falha ao verificar pausa do contato: ${error.message}`);

  const { isPauseActive } = await import("@/lib/ia-pause");
  const active = isPauseActive(data?.pausado, data?.pausado_ate);
  if (data?.pausado && data?.pausado_ate && !active) {
    const { error: resumeError } = await admin
      .from("contact_pause")
      .update({ pausado: false, pausado_ate: null })
      .eq("company_id", companyId)
      .eq("numero", numero);
    if (resumeError) throw new Error(`Falha ao retomar a IA automaticamente: ${resumeError.message}`);
  }
  return active;
}

async function upsertCard(
  admin: any,
  companyId: string,
  userId: string,
  numero: string,
  nome: string | undefined,
  ultimaMensagem: string,
  stages: Array<{ id: string; nome: string; tipo: "normal" | "ganho" | "perda" }>,
  proposedStageName?: string | null,
) {
  const { data: existing } = await admin
    .from("crm_cards")
    .select("status, nome, stage_id")
    .eq("company_id", companyId)
    .eq("numero", numero)
    .maybeSingle();

  const stageByName = new Map(stages.map((s) => [s.nome.toLowerCase(), s]));
  const stageById = new Map(stages.map((s) => [s.id, s]));

  const currentStage = existing?.stage_id ? stageById.get(existing.stage_id) : undefined;
  const currentTipo = currentStage?.tipo ?? (existing?.status ? stageByName.get(String(existing.status).toLowerCase())?.tipo : undefined);
  const isLocked = currentTipo === "ganho" || currentTipo === "perda";

  const proposed = proposedStageName ? stageByName.get(proposedStageName.toLowerCase()) : undefined;

  let finalStage = currentStage;
  if (proposed && !isLocked) finalStage = proposed;
  if (!finalStage) finalStage = stages[0]; // fallback

  const payload: any = {
    company_id: companyId,
    user_id: userId,
    numero,
    nome: existing?.nome || nome || null,
    ultima_mensagem: ultimaMensagem.slice(0, 240),
    ultima_em: new Date().toISOString(),
  };
  if (finalStage) {
    payload.stage_id = finalStage.id;
    payload.status = finalStage.nome;
  } else if (existing?.status) {
    payload.status = existing.status;
  } else {
    payload.status = "Conversas";
  }

  await admin
    .from("crm_cards")
    .upsert(payload, { onConflict: "company_id,numero" });
}
