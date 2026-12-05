import 'server-only';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Local disk storage for uploaded images. For multi-server production, swap these two
// functions for an object store (S3, R2, GCS) behind a CDN; nothing else needs to change.

const UPLOAD_DIR = path.join(process.cwd(), 'storage', 'uploads');
export const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;

const TYPES = {
  jpg: { mime: 'image/jpeg', test: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  png: { mime: 'image/png', test: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  webp: { mime: 'image/webp', test: (b: Buffer) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
} as const;
type Ext = keyof typeof TYPES;

/** Detects the real file type from its bytes; the browser-supplied type and name are ignored. */
export function sniffImage(buf: Buffer): Ext | null {
  for (const [ext, t] of Object.entries(TYPES) as [Ext, (typeof TYPES)[Ext]][]) {
    if (t.test(buf)) return ext;
  }
  return null;
}

export async function saveImage(buf: Buffer): Promise<string> {
  const ext = sniffImage(buf);
  if (!ext) throw new Error('Only JPEG, PNG or WebP images are accepted.');
  if (buf.length > MAX_UPLOAD_BYTES) throw new Error('Images must be 6 MB or smaller.');
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomBytes(16).toString('hex')}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), buf, { flag: 'wx' });
  return `/media/${name}`;
}

export async function readImage(name: string): Promise<{ data: Buffer; mime: string } | null> {
  const m = /^([a-f0-9]{32})\.(jpg|png|webp)$/.exec(name);
  if (!m) return null; // strict pattern: no path traversal possible
  try {
    const data = await readFile(path.join(UPLOAD_DIR, name));
    return { data, mime: TYPES[m[2] as Ext].mime };
  } catch {
    return null;
  }
}
