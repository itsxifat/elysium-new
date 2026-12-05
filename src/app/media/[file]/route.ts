import { readImage } from '@/lib/storage';

// Serves uploaded images. Names are random and content never changes, so responses are
// cached for a year at the CDN and in browsers. next/image optimises them on top of this.
export async function GET(_request: Request, ctx: RouteContext<'/media/[file]'>) {
  const { file } = await ctx.params;
  const image = await readImage(file);
  if (!image) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(image.data), {
    headers: {
      'Content-Type': image.mime,
      'Content-Length': String(image.data.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  });
}
