# Tarefas

- [x] Corrigir instalação global de GTM-WZZDNQDB sem aviso de consentimento (nova escolha de Edson); cadastro e privacidade conferidos no navegador com Brasil e Alemanha simulados, sem envio ao Google, sem duplicidade e com bloqueio regional.

- [ ] Validar entrega dos alertas de WhatsApp ao Master e ao responsável após verificação do domínio notify.boxbotplataforma.com.br e publicação; envio preparado nos eventos de cadastro e conexão, sem disparar em atualizações repetidas.

- [x] Corrigir limite fixo da tela Conexão para usar a empresa aberta pelo Master e liberar novos números no Anual (12) e Semestral (6); 13 testes passaram e botão/formulário conferidos na empresa Anual sem criar conexão real.

- [x] Reforçar exclusão do login responsável quando o cadastro da empresa não tem vínculo de proprietário, preservando equipe e contas Master; empresa temporária excluída pela tela e banco confirmou ausência do login e dos vínculos; 164 testes passaram.

- [x] Adicionar exclusão confirmada de todas as conversas da empresa aberta, preservando CRM, WhatsApp e mensagens novas; 7 testes passaram e confirmação/cancelamento conferidos na tela, sem apagar dados reais.

- [x] Liberar Financeiro em todos os planos, preservando ativação individual e isolamento entre empresas; regra no banco conferida e 20 testes passaram.
- [x] Destacar na página inicial e nos planos que o Financeiro está incluído em todos os planos; conferido em computador e celular.
- [x] Solicitar publicação das alterações no domínio oficial após as verificações.
- [ ] Conferir ativação e lançamentos com administrador de empresa — a sessão disponível é Master sem vínculo de empresa; depende de teste do administrador.

- [x] Liberar escolha de GPT e Anthropic (Claude) em todos os planos, preservando créditos e demais regras; 19 testes passaram.
- [ ] Validar resposta real de GPT/Claude — depende de selecionar o provedor, configurar a chave própria e enviar uma mensagem após publicação.

- [x] Corrigir o silêncio após arquivos com leitura dos formatos suportados e aviso de falha, preservando pausas e sem confirmar pagamento.
- [ ] Validar confirmação de arquivo no WhatsApp real — depende de publicação e envio pelo celular.
- [x] Incluir leitura e conferência do conteúdo de documentos recebidos pelo agente, sem confirmar recebimento financeiro e com aviso para formatos não suportados; PDF fictício lido no modelo atual e 31 testes passaram.

- [x] Corrigir o recebimento e download seguro de comprovantes PDF no WhatsApp, sem ativar pagamentos.
- [x] Testar documentos com e sem legenda, download integral, persistência, bloqueio de duplicidade e exclusão dos arquivos temporários.
- [x] Ampliar recebimento e download privado para todos os arquivos: documentos, imagens, vídeos, áudios e figurinhas; testes sintéticos no aviso de recebimento e tela de Conversas passaram. Entrega real pela Evolution depende de publicação e envio pelo celular.

- [x] Recarregar automaticamente 200 créditos no Mensal, 1.600 no Prata semestral e 4.000 no Ouro anual ao confirmar o pagamento.
- [x] Impedir créditos duplicados na mesma confirmação e testar a ativação sem alterar empresas reais.
- [x] Adicionar exclusão confirmada do contato na tela **Conversas**, limitada à empresa e removendo apenas os dados relacionados àquele número.
- [x] Testar a exclusão no fluxo real sem afetar outros contatos, empresas ou integrações.
- [x] Substituir palavras de pausa por pausa imediata no atendimento humano e retorno automático após 10, 20, 30 ou 60 minutos.
- [x] Impedir que respostas enviadas pela própria plataforma sejam confundidas com atendimento humano.
- [x] Testar pausa, retorno automático, ausência dos comandos e telas de ajuste fino.
- [x] Apresentar uma base recomendada de créditos de IA para Mensal, Prata semestral e Ouro anual, sem alterar os planos.
- [x] Adicionar exclusão de empresa no Master, restrita ao super-admin e com confirmação pelo nome.
- [x] Testar a exclusão com uma empresa temporária e confirmar que os dados relacionados são removidos sem apagar outras empresas.
- [ ] Cadastrar a Lojastiko com o mesmo responsável da Boxbot — usar **Master → Nova empresa** (o cadastro inicial rejeita o e-mail existente) e escolher o plano.
- [x] Alterar a exclusão de empresa para apagar também o login do responsável, inclusive seus acessos a outras empresas, preservando equipe, contas Master e dados das demais empresas.
- [x] Testar a exclusão completa com empresa e contas temporárias, sem afetar Boxbot ou outros acessos.
- [x] Conectar boxbotplataforma.com.br como domínio próprio, com www redirecionando para ele.
- [ ] Conferir com o dono os valores do plano Prata semestral: o cadastro atual está R$ 220,00, 500 contatos e 1.600 conversas/mês, mas o pedido anterior foi R$ 230,00, 700 contatos e 700 mensagens — aguardando a decisão de qual prevalece.

- [x] Criar cadastro de Mídia com IA por empresa, com arquivo, descrição de quando enviar e ativação.
- [x] Enviar a mídia escolhida pela IA no WhatsApp real e apresentar a seleção no teste do agente; 22 testes passaram.
- [ ] Validar o envio com arquivo real no WhatsApp — depende de mensagem pelo celular após publicação; o teste com a IA não rodou porque o saldo de IA do workspace está zerado.
- [x] Limitar o envio de mídias cadastradas ao agente marcado para isso (na Boxbot, somente o Agente 10).
- [x] Solicitar a publicação no domínio oficial após corrigir o envio de mídia do Agente 10.
- [x] Diagnosticar, somente leitura, o aviso “Créditos de IA esgotados no workspace” da empresa SDOTECH.
- [x] Permitir que todos os agentes enviem as mídias cadastradas conforme a pergunta do cliente e tornar o envio obrigatório quando a situação corresponde (substitui o limite ao Agente 10).
- [ ] Validar no WhatsApp real a mídia "aplicativo pedindo usuário e senha" — depende de publicação e mensagem pelo celular.
- [x] Remover a espera fixa de 15 s (indicador de digitação aguardado) antes de cada resposta no WhatsApp.
- [ ] Conferir o novo tempo de resposta no WhatsApp real — depende de publicação e mensagem pelo celular.
- [ ] Conferir no celular que o “digitando…” aparece enquanto o agente prepara a resposta — depende de mensagem real após a publicação.
- [x] Enviar o “digitando…” para o endereço real da conversa (@lid) e marcar como lidas as mensagens que a IA atende.
- [ ] Conferir no celular os pontinhos e os tiques azuis — depende de mensagem real após a publicação.
- [x] Decidir o envio de mídia por uma escolha separada (modelo fixo), para funcionar igual com GPT, Claude ou Gemini — a mídia da TV LG falhava com o GPT.
- [x] Enviar o “digitando…” também ao endereço interno da conversa buscado no servidor do WhatsApp quando o aviso não o traz.
- [ ] Conferir no celular a mídia da TV LG e os pontinhos — depende de mensagem real após a publicação.


- [x] Disponibilizar consultas REST pelo agente para outras APIs externas, com chave individual, GET/JSON, campos escolhidos e aprovação do endereço pelo Master; tela conferida em duas empresas e 137 testes passaram.

- [ ] Validar outra API externa real — depende de endereço, chave e mapeamento conforme documentação do serviço e aprovação do Master.


- [x] Retirar integração específica do Gestor e manter somente APIs externas genéricas; 124 testes passaram e formulário conferido pelo acesso Master, sem salvar dados reais.

- [x] Incluir campos de função, método GET, descrição, URL dinâmica, parâmetros, autenticação, cabeçalhos e instrução da IA; 128 testes passaram, salvar/reabrir/excluir conferidos em conexão temporária e resposta da IA testada com assinatura fictícia.
- [x] Retirar somente da tela os campos de disparo, formato da API e campos de resposta, preservando regras atuais; formulário conferido no navegador sem alterar conexões.
- [x] Adicionar botão para testar consulta antes de salvar, sem persistir chave ou dados e mantendo aprovação de endereço e acesso por empresa; 17 testes da integração passaram e avisos conferidos na tela sem chamar API externa real.
- [x] Liberar teste e ativação de API para responsáveis e administradores da própria empresa, sem exigir Master e preservando consultas GET e identidade do cliente; permissões verificadas em testes.
- [x] Corrigir salvamento sem exigir os campos retirados da tela, preservando configurações existentes e sem expor dados arbitrários ao agente; salvar, reabrir e excluir conexão temporária conferidos no navegador e 24 testes da integração passaram.
- [x] Reconhecer perguntas pela descrição/instrução quando não há termos e ler somente plano, situação e vencimento dos campos padrão de assinaturas, após verificar WhatsApp; regras explícitas preservadas.
- [x] Impedir que pergunta de vencimento ignore a API salva e caia em encaminhamento interno; conferido no teste da tela com a conexão real e nos testes da consulta.
- [x] Não mencionar agentes internos ao cliente nas respostas, inclusive com prompt personalizado; filtro e regra de atendimento testados.
- [x] Responder com dados verificados da API salva mesmo sem campos ocultos, preservando o WhatsApp e sem revelar senhas ou chaves; resposta com data e erro HTTP 403 testados com dados fictícios.
- [x] Enviar sempre o prefixo Bearer no cabeçalho Authorization, mesmo quando a empresa salva a chave sem ele; 146 testes passaram, sendo 2 novos.
- [ ] Confirmar vencimento pela API real no WhatsApp após publicação — teste da conexão salva ainda retorna HTTP 403; depende do serviço externo aceitar a consulta.
- [x] Corrigir o interruptor "Usar meu prompt" para salvar ao desmarcar sem voltar ativo ao clicar em Salvar (salva imediatamente ao alternar, confere no banco e mantém a tela sincronizada com o botão Salvar do topo).
- [x] Esconder a marca Lovable no rodapé do site publicado.

- [x] Chave do GPT cadastrada só pelo Master (a chave do Edson), usada pelas empresas sem que vejam; empresa pode continuar com a própria chave. Tela do Master e da empresa conferidas com chave fictícia (já removida); 150 testes passaram.
- [ ] Conferir resposta real do GPT com a chave do Master — depende de o Edson salvar a chave verdadeira em Master → Configurações.
- [x] Publicar o site depois de concluir a chave do GPT do Master (publicação solicitada).

- [x] Exigir autorização salva pelo Master por empresa para usar a chave GPT do servidor, sem fallback automático por campo vazio; tela conferida sem salvar dados reais e 156 testes passaram.
- [ ] Validar ativação e resposta real por empresa com chave do servidor — depende de chave verdadeira cadastrada pelo Master e autorização da empresa.

- [x] Corrigir WhatsApp e créditos ao entrar na empresa pelo Master; navegador confirmou WhatsApp conectado, 4.437 créditos e Atualizar na tela Conexão; 161 testes passaram.

- [x] Excluir todos os logins da empresa (responsável e equipe) junto com a empresa, preservando contas Master e quem ainda acessa outra empresa; regra coberta por testes.

- [x] Corrigir erro ao ativar a chave GPT do servidor para uma empresa (não troca mais o dono da configuração pelo Master); coberto por testes.
- [x] Opção "Ativar plano" na lista de empresas do Master: passa a empresa em teste para ativa no plano escolhido e libera os créditos do plano.

- [x] Liberar edição do limite de números de WhatsApp nos planos (Mensal = 1, Semestral = 6, Anual = 12) e suportar múltiplas conexões WhatsApp por empresa.
- [ ] Publicar o site após concluir e testar os múltiplos números de WhatsApp.

- [x] Mostrar no Master os cadastros sem empresa, com exclusão, e permitir reutilizar o mesmo e-mail em Nova empresa; perfis de login voltaram a ser registrados automaticamente.
