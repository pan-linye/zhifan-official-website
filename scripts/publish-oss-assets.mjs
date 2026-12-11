import { createOssMediaService } from '../server/oss.mjs';

const mode = process.argv.includes('--verify-only') ? 'verify' : 'sync';
const oss = createOssMediaService();

try {
  if (mode === 'verify') {
    const res = await oss.verifyConnectivity();
    console.log(JSON.stringify({ ok: true, mode, ...res }, null, 2));
  } else {
    await oss.verifyConnectivity();
    const res = await oss.syncAllSiteMedia();
    console.log(JSON.stringify({ ok: true, mode, ...res }, null, 2));
  }
} catch (error) {
  console.error(JSON.stringify({
    ok: false,
    mode,
    message: error instanceof Error ? error.message : 'OSS sync failed',
  }));
  process.exit(1);
}
