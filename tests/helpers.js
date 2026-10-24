import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/** Run `fn` with a fresh temporary directory and clean it up afterwards. */
export async function withTempDir(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'czoz-content-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
