import { open, mkdir, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';
import { hostname } from 'node:os';

/**
 * All writers sharing a data directory must use this protocol. Only the holder
 * removes a lock; age cannot prove that a paused process has stopped writing.
 * Abandoned locks require recovery with every writer stopped (see README).
 */
export async function withFileLock(path, action, { busyError, attempts = 100, delayMs = 30 } = {}) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  let handle;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try { handle = await open(path, 'wx', 0o600); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (attempt + 1 < attempts) await new Promise((done) => setTimeout(done, delayMs));
    }
  }
  if (!handle) throw busyError?.() || new Error('The data store is busy.');
  try {
    await handle.writeFile(JSON.stringify({ pid: process.pid, host: hostname(), acquiredAt: new Date().toISOString() }) + '\n');
    await handle.sync();
    return await action();
  } finally {
    try { await handle.close(); }
    finally { await unlink(path).catch((error) => { if (error.code !== 'ENOENT') throw error; }); }
  }
}
