// @ts-expect-error Bun is the project's test runner; its types are not installed.
import { expect, test } from 'bun:test';
import { becameWhatsappConnected, whatsappAlertRecipients } from './whatsapp-alert';
test('alerta somente ao passar para conectado, não a cada atualização', () => {
  expect(becameWhatsappConnected('connecting', 'connected')).toBe(true);
  expect(becameWhatsappConnected('disconnected', 'connected')).toBe(true);
  expect(becameWhatsappConnected('connected', 'connected')).toBe(false);
  expect(becameWhatsappConnected('open', 'connected')).toBe(false);
  expect(becameWhatsappConnected('connecting', 'disconnected')).toBe(false);
});
test('Master e responsável recebem uma vez quando são a mesma pessoa', () => {
  expect(whatsappAlertRecipients(['MASTER@example.com'], ['owner@example.com', 'master@example.com'])).toEqual(['master@example.com', 'owner@example.com']);
});