import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MailService } from './mail.mjs';

type Mail = {
  from: { name: string; address: string }; to: string; subject: string; text: string; html?: string;
  disableFileAccess: boolean; disableUrlAccess: boolean;
};
type Delivery = { accepted?: (string | { address: string })[]; rejected?: unknown[] };
export function createContactHandler(options?: {
  env?: Record<string, string | undefined>;
  dataDir?: string;
  sendMail?: (mail: Mail) => Promise<Delivery>;
  mailService?: MailService;
  mailDataDir?: string;
}): (req: IncomingMessage, res: ServerResponse, next?: () => void) => Promise<void>;
