export type MailSettings = {
  version: number; provider: 'feishu' | 'custom'; enabled: boolean; recipient: string; sender: string;
  username: string; host: string; port: number; secure: boolean; passwordSet: boolean; configured: boolean;
  source: 'saved' | 'environment' | 'default';
};
type InternalSettings = Omit<MailSettings, 'passwordSet' | 'configured'> & { password: string };
type SettingsInput = Omit<MailSettings, 'passwordSet' | 'configured' | 'source' | 'username'> & { username?: string; password?: string };
type Mail = { from: { name: string; address: string }; to: string; subject: string; text: string; disableFileAccess: boolean; disableUrlAccess: boolean };
type Delivery = { accepted?: (string | { address: string })[]; rejected?: unknown[] };
type Transport = { verify: () => Promise<unknown>; sendMail: (mail: Mail) => Promise<Delivery>; close?: () => void };
export class MailError extends Error { status: number; constructor(status: number, message: string); }
export type MailService = {
  current: () => Promise<InternalSettings>;
  deliveryConfig: (input?: { version: number }) => Promise<InternalSettings | null>;
  view: () => Promise<MailSettings>;
  save: (input: SettingsInput) => Promise<MailSettings>;
  verify: (input: { version: number }) => Promise<{ message: string }>;
  test: (input: { version: number; requestId: string }) => Promise<{ message: string }>;
  sendInquiry: (config: InternalSettings, contact: Record<string, string>, sendMail?: (mail: Mail) => Promise<Delivery>) => Promise<void>;
  throttleSend: () => void;
};
export function createMailService(options?: {
  env?: Record<string, string | undefined>;
  dataDir?: string;
  createTransport?: (options: Record<string, unknown>) => Transport;
}): MailService;
