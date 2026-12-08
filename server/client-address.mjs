import { isIP } from 'node:net';

function normalize(value) {
  if (typeof value !== 'string') return '';
  const address = value.trim();
  const family = isIP(address);
  if (family === 4) return address;
  if (family !== 6) return '';
  try {
    const canonical = new URL(`http://[${address}]`).hostname.slice(1, -1);
    const mapped = /^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/.exec(canonical);
    if (!mapped) return canonical;
    const high = parseInt(mapped[1], 16), low = parseInt(mapped[2], 16);
    return [high >> 8, high & 255, low >> 8, low & 255].join('.');
  } catch { return ''; }
}

/** Forwarded addresses are usable only across an explicitly trusted proxy chain. */
export function createClientAddressReader(env = process.env) {
  const configured = (env.TRUSTED_PROXY_IPS || '').split(',').map((value) => value.trim()).filter(Boolean);
  const trusted = new Set(configured.map((value) => {
    const address = normalize(value);
    if (!address) throw new Error('TRUSTED_PROXY_IPS must contain exact IP addresses.');
    return address;
  }));
  return (req) => {
    const peer = normalize(req.socket.remoteAddress) || 'unknown';
    if (!trusted.has(peer)) return peer;
    const header = req.headers['x-forwarded-for'];
    if (typeof header !== 'string' || header.length > 2048) return peer;
    const chain = header.split(',').map(normalize);
    if (!chain.length || chain.length > 20 || chain.some((value) => !value)) return peer;
    let address = peer;
    for (let index = chain.length - 1; index >= 0 && trusted.has(address); index--) address = chain[index];
    return address;
  };
}
