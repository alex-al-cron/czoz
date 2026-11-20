/**
 * Filesystem helpers with strict UTF-8 checks, byte-size limits,
 * and crash-safe atomic writes via temp-file + fsync + rename.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { ContentError } from '../../errors/index.js';

const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/;
const TRANSIENT_RENAME_ERRORS = new Set(['EPERM', 'EACCES', 'EBUSY', 'EAGAIN']);

function fail(code, message, details = {}) {
  throw new ContentError(code, message, details);
}

/** Assert that a Buffer contains well-formed UTF-8 bytes. */
export function assertUtf8Buffer(buffer, { filePath = '<buffer>' } = {}) {
  if (!Buffer.isBuffer(buffer)) {
    fail('INVALID_INPUT', 'assertUtf8Buffer expects a Buffer');
  }
  try {
    new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer);
  } catch (error) {
    fail('INVALID_UTF8', `Invalid UTF-8 encoding in ${filePath}`, { filePath, cause: error.message });
  }
  return buffer;
}

/** Assert that a string can be encoded as well-formed UTF-8 (no lone surrogates). */
export function assertUtf8String(text, { field = 'content' } = {}) {
  if (typeof text !== 'string') {
    fail('INVALID_INPUT', `${field} must be a string`);
  }
  if (LONE_SURROGATE_RE.test(text)) {
    fail('INVALID_UTF8', `${field} contains unpaired UTF-16 surrogates`, { field });
  }
  return text;
}

/**
 * Read a file as bytes while enforcing an upper size limit.
 * The allocated buffer never exceeds `maxBytes + 1` even if the file grows mid-read.
 */
export async function readFileWithLimit(filePath, options = {}) {
  const {
    maxBytes = 10 * 1024 * 1024,
    ioCode = 'FILE_NOT_FOUND',
    requireValidUtf8 = true,
  } = options;
  if (!Number.isInteger(maxBytes) || maxBytes < 1) {
    fail('CONFIG_OUT_OF_RANGE', `maxBytes must be a positive integer, got ${maxBytes}`);
  }
  let handle;
  try {
    handle = await open(filePath, 'r');
  } catch (error) {
    fail(ioCode, `Cannot read file at ${filePath}`, { filePath, cause: error.message });
  }
  try {
    const { size } = await handle.stat();
    if (size > maxBytes) {
      fail('FILE_TOO_LARGE', `File at ${filePath} is ${size} bytes, exceeding the ${maxBytes}-byte limit`, {
        filePath,
        bytes: size,
        maxBytes,
      });
    }
    const capacity = Math.min(size, maxBytes) + 1;
    const buffer = Buffer.allocUnsafe(capacity);
    let total = 0;
    while (total < capacity) {
      const { bytesRead } = await handle.read(buffer, total, capacity - total, total);
      if (bytesRead === 0) break;
      total += bytesRead;
      if (total > maxBytes) {
        fail('FILE_TOO_LARGE', `File at ${filePath} exceeds the ${maxBytes}-byte limit`, {
          filePath,
          bytes: total,
          maxBytes,
        });
      }
    }
    const result = buffer.subarray(0, total);
    if (requireValidUtf8) assertUtf8Buffer(result, { filePath });
    return result;
  } finally {
    await handle.close();
  }
}

/** Read a UTF-8 text file with size and encoding checks. */
export async function readTextFileWithLimit(filePath, options = {}) {
  const buffer = await readFileWithLimit(filePath, options);
  return buffer.toString('utf8');
}

/**
 * Atomically write text or bytes by creating a unique temp file in the target
 * directory, flushing it to disk, and renaming it over the destination.
 * The destination is never truncated if writing fails.
 */
export async function writeFileAtomic(filePath, data, options = {}) {
  const {
    retries = 2,
    tmpPrefix = '.czoz-tmp-',
    fsync = true,
  } = options;
  if (typeof filePath !== 'string' || filePath.trim() === '' || filePath.includes('\0')) {
    fail('UNSAFE_PATH', 'Atomic write requires a safe destination path', { filePath });
  }
  if (!Number.isInteger(retries) || retries < 0 || retries > 10) {
    fail('CONFIG_OUT_OF_RANGE', `write.retries must be an integer between 0 and 10, got ${retries}`);
  }
  let buffer;
  if (typeof data === 'string') {
    assertUtf8String(data, { field: `content for ${filePath}` });
    buffer = Buffer.from(data, 'utf8');
  } else if (Buffer.isBuffer(data)) {
    buffer = data;
  } else if (data instanceof Uint8Array) {
    buffer = Buffer.from(data);
  } else {
    fail('INVALID_INPUT', 'Atomic write requires a string, Buffer, or Uint8Array');
  }

  const target = path.resolve(filePath);
  const dir = path.dirname(target);
  await mkdir(dir, { recursive: true });
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const tempPath = path.join(dir, `${tmpPrefix}${process.pid}-${randomUUID().slice(0, 8)}.tmp`);
    let created = false;
    try {
      const handle = await open(tempPath, 'wx');
      created = true;
      try {
        await handle.writeFile(buffer);
        if (fsync) await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(tempPath, target);
      return { filePath: target, bytes: buffer.length, tempPath };
    } catch (error) {
      lastError = error;
      if (created) {
        await unlink(tempPath).catch(() => {});
      }
      const transient = TRANSIENT_RENAME_ERRORS.has(error.code);
      if (!transient || attempt === retries) break;
    }
  }
  fail('ATOMIC_WRITE_FAILED', `Atomic write failed for ${target}: ${lastError?.message || lastError}`, {
    filePath: target,
    cause: lastError?.message || String(lastError),
  });
}

/** Serialize JSON as UTF-8 and write it atomically. */
export async function writeJsonAtomic(filePath, value, options = {}) {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  return writeFileAtomic(filePath, text, options);
}
