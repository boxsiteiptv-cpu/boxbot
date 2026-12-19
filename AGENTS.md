# Architecture

- Receive all WhatsApp attachments independently of captions and keep bytes in a private bucket with message-linked company access; this prevents silent file loss and public receipt exposure.
- Authorize attachment downloads using the selected message's tenant RLS before any privileged media retrieval; this preserves tenant isolation for multi-company accounts.
- Delete stored WhatsApp attachments together with their contact or company; this avoids leaving receipts behind after permanent deletion.
- Register attachments without sending them to text-only AI or confirming payments; receiving a file is not evidence of its contents or settlement.
- Read supported attachments through typed multimodal inputs on the existing Gemini call after tenant, pause and safety checks; preserve custom prompts and treat documents as untrusted evidence, never payment confirmation. Unsupported formats or failed reads receive explicit deterministic notices without truncation.
- Serve attachments as binary downloads, never inline executable content, and show explicit size/download failures without truncation; files received from contacts are untrusted.
- Keep application and presentation palette tokens in src/styles.css and derive presentation aliases from the shared theme; this prevents entry pages and internal screens from drifting apart.
- Read WhatsApp attachments with Gemini even when the company picked OpenAI/Claude for text; only the Gemini path supports every received format (PDF, image, audio, video).
- Store outbound media in a separate private library with company-scoped metadata and storage policies; this keeps customer attachments separate from reusable company media.
- Authorize media library operations through the caller's company role before saving or deleting files, and remove library files before permanent company deletion; this preserves tenant isolation and prevents orphaned media.
- Choose which registered media to send with a dedicated fixed-model selection over the conversation, falling back to reply markers only if it fails; the text model chosen by a company does not follow send markers reliably.

- Keep Gestor Tec Pro credentials encrypted with company-bound AES-GCM, expose only connection metadata, and resolve access delivery from the authenticated WhatsApp sender; this prevents cross-company and cross-number credential disclosure.

- External REST queries use company-encrypted keys, GET-only approved exact endpoints, verified WhatsApp matching and explicit response fields; this limits tenant data disclosure and arbitrary outbound requests. Protected sends store only hashed echoes, not customer credentials.
