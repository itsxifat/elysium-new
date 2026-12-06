import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Encryption at rest for third-party credentials (courier API keys, merchant panel logins), so a
// database dump or backup alone never reveals them. AES-256-GCM with a key that lives outside the
// database: APP_SECRET from the environment when set, otherwise a random key generated once in
// storage/keys/ (storage/ survives releases on the server and is never committed).

const KEY_FILE = path.join(process.cwd(), 'storage', 'keys', 'secrets.key');
let keyPromise: Promise<Buffer> | null = null;

async function loadKey(): Promise<Buffer> {
  const env = process.env.APP_SECRET?.trim();
  if (env && env.length >= 32) return createHash('sha256').update(env).digest();
  try {
    const raw = await readFile(KEY_FILE);
    if (raw.length === 32) return raw;
  } catch {
    // first use: create it below
  }
  await mkdir(path.dirname(KEY_FILE), { recursive: true, mode: 0o700 });
  const key = randomBytes(32);
  try {
    await writeFile(KEY_FILE, key, { flag: 'wx', mode: 0o600 });
    await chmod(KEY_FILE, 0o600);
    return key;
  } catch {
    // Another request created it first: use theirs.
    const raw = await readFile(KEY_FILE);
    if (raw.length !== 32) throw new Error('storage/keys/secrets.key is damaged');
    return raw;
  }
}

function key() {
  keyPromise ??= loadKey().catch((e) => {
    keyPromise = null;
    throw e;
  });
  return keyPromise;
}

export async function seal(value: unknown): Promise<string> {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', await key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

/** Decrypts what seal() produced. Empty or unreadable input (a lost key) gives the fallback. */
export async function unseal<T>(sealed: string, fallback: T): Promise<T> {
  if (!sealed) return fallback;
  const [v, iv, tag, body] = sealed.split('.');
  if (v !== 'v1' || !iv || !tag || !body) return fallback;
  try {
    const d = createDecipheriv('aes-256-gcm', await key(), Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    const text = Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8');
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
