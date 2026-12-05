import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { NO_STORE, isSameOrigin } from '@/lib/security';
import { MAX_UPLOAD_BYTES, saveImage, sniffImage } from '@/lib/storage';

// Image uploads for product media (admins) and review photos (anyone, tightly limited).
// The file's real type is read from its bytes; its name and declared type are ignored.
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: NO_STORE });

  const scope = new URL(request.url).searchParams.get('scope') === 'admin' ? 'admin' : 'review';
  if (scope === 'admin') {
    const user = await getCurrentUser();
    if (user?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: NO_STORE });
  } else {
    const limit = await rateLimit('upload-review', 12, 60 * 60, await clientIp());
    if (!limit.ok) return NextResponse.json({ error: 'Too many uploads. Try again later.' }, { status: 429, headers: NO_STORE });
  }

  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_UPLOAD_BYTES + 64 * 1024) {
    return NextResponse.json({ error: 'Images must be 6 MB or smaller.' }, { status: 413, headers: NO_STORE });
  }

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get('file');
  } catch {
    return NextResponse.json({ error: 'Upload failed.' }, { status: 400, headers: NO_STORE });
  }
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose an image.' }, { status: 400, headers: NO_STORE });
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'Images must be 6 MB or smaller.' }, { status: 413, headers: NO_STORE });
  }
  const buf = Buffer.from(await file.arrayBuffer());
  if (!sniffImage(buf)) {
    return NextResponse.json({ error: 'Only JPEG, PNG or WebP images are accepted.' }, { status: 415, headers: NO_STORE });
  }
  const url = await saveImage(buf);
  return NextResponse.json({ url }, { headers: NO_STORE });
}
