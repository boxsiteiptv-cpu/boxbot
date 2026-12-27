import { whatsappAlertRecipients } from './whatsapp-alert';

/** Only called after an authorized company write succeeds. No browser-supplied recipients. */
export async function sendWhatsappAlert(companyId: string, instanceId: string, event: 'added' | 'connected', occurredAt: string) {
  try {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const [company, instance, masters, owners] = await Promise.all([
      db.from('company').select('nome').eq('id', companyId).single(),
      db.from('whatsapp_instances').select('label,numero').eq('company_id', companyId).eq('id', instanceId).single(),
      db.from('user_roles').select('user_id').eq('role', 'super_admin'),
      db.from('company_user').select('user_id').eq('company_id', companyId).eq('role', 'owner').eq('ativo', true),
    ]);
    if (company.error || instance.error || masters.error || owners.error) throw new Error('alert_lookup_failed');
    const masterIds = (masters.data ?? []).map(row => row.user_id);
    const ownerIds = (owners.data ?? []).map(row => row.user_id);
    const ids = [...new Set([...masterIds, ...ownerIds])];
    if (!ids.length) return;
    const profiles = await db.from('profiles').select('user_id,email').in('user_id', ids);
    if (profiles.error) throw new Error('alert_recipients_failed');
    const emails = (userIds: string[]) => (profiles.data ?? []).filter(row => userIds.includes(row.user_id)).map(row => row.email ?? '');
    const recipients = whatsappAlertRecipients(emails(masterIds), emails(ownerIds));
    const { sendTemplateEmail } = await import('./email-templates/send-email');
    for (const recipient of recipients) {
      try {
        await sendTemplateEmail('whatsapp-alert', recipient, {
          templateData: { companyName: company.data.nome, lineName: instance.data.label ?? 'WhatsApp', number: instance.data.numero ?? '', event, occurredAt },
          idempotencyKey: `whatsapp-alert:${instanceId}:${event}:${occurredAt}:${recipient}`,
        });
      } catch { console.warn('[whatsapp-alert] Email não enviado; confira More → Emails.'); }
    }
  } catch { console.warn('[whatsapp-alert] Não foi possível preparar o alerta.'); }
}