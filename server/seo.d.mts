import type { IncomingMessage, ServerResponse } from 'node:http';

export function createSeoHelper(options?: {
  env?: Record<string, string | undefined>;
  siteDataDir?: string;
  worksDataDir?: string;
  newsDataDir?: string;
}): {
  renderHtmlForRequest: (
    templateHtml: string,
    req: Partial<IncomingMessage> | { url?: string; headers?: Record<string, string | string[] | undefined>; socket?: { encrypted?: boolean } },
    overridePath?: string,
  ) => Promise<{ status: number; html: string }>;
  buildSitemapXml: (req: Partial<IncomingMessage>) => Promise<string>;
  buildRobotsTxt: (req: Partial<IncomingMessage>) => string;
  middleware: (req: IncomingMessage, res: ServerResponse, next?: () => void) => void;
};
