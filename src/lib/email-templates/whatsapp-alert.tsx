import { Body, Container, Head, Heading, Html, Preview, Text } from '@react-email/components';
import type { TemplateEntry } from './registry';

function WhatsappAlert({ companyName = 'Empresa', lineName = 'WhatsApp', number = '', event = 'added', occurredAt = '' }: { companyName?: string; lineName?: string; number?: string; event?: string; occurredAt?: string }) {
  const action = event === 'connected' ? 'conectou um número de WhatsApp' : 'adicionou uma nova conexão de WhatsApp';
  return <Html lang="pt-BR"><Head /><Preview>{companyName} {action}</Preview>
    <Body style={{ backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif', color: '#182f32' }}>
      <Container style={{ padding: '28px' }}><Heading>Boxbot — Alerta de WhatsApp</Heading>
        <Text>{companyName} {action}.</Text><Text>Linha: {lineName}</Text>
        {number && <Text>Número: {number}</Text>}<Text>Data e hora: {occurredAt}</Text>
        {event !== 'connected' && <Text>Adicionar a conexão não significa que o celular já foi pareado.</Text>}
      </Container>
    </Body></Html>;
}
export const template = { component: WhatsappAlert, subject: 'Boxbot — Atualização de WhatsApp da empresa', displayName: 'Alerta de WhatsApp', previewData: { companyName: 'Empresa exemplo', lineName: 'Atendimento', event: 'connected', occurredAt: '27/12/2026 01:00' } } satisfies TemplateEntry;