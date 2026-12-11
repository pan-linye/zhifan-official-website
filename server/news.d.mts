import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MailService } from './mail.mjs';
export function createNewsHandler(options?: {
  env?: Record<string, string | undefined>;
  dataDir?: string;
  partnerDataDir?: string;
  teamDataDir?: string;
  worksDataDir?: string;
  siteDataDir?: string;
  contactDataDir?: string;
  mailDataDir?: string;
  mailService?: MailService;
}): (req: IncomingMessage, res: ServerResponse, next?: () => void) => Promise<void>;
