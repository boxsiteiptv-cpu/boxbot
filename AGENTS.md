# Architecture

- Receive WhatsApp PDFs independently of captions and keep bytes in a private bucket with message-linked company access; this prevents silent document loss and public receipt exposure.
- Authorize attachment downloads using the selected message's tenant RLS before any privileged media retrieval; this preserves tenant isolation for multi-company accounts.
- Delete stored WhatsApp PDFs together with their contact or company; this avoids leaving receipts behind after permanent deletion.
- Register PDF arrivals without sending them to text-only AI or confirming payments; receiving a file is not evidence of its contents or settlement.