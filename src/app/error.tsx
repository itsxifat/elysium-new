'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main id="main" className="px-gutter flex min-h-[60dvh] flex-col items-center justify-center gap-5 py-24 text-center">
      <span className="text-[12px] text-graphite">Something went wrong</span>
      <h1 className="text-[clamp(28px,3vw,40px)] leading-none tracking-[-0.03em]">We couldn’t load this page.</h1>
      <p className="max-w-[44ch] text-[15px] text-graphite">Please try again. If it keeps happening, our client care team can help.</p>
      {error.digest ? <p className="text-[12px] text-graphite">Reference: {error.digest}</p> : null}
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={reset} className="btn btn-primary btn-lg">
          Try again
        </button>
        <Link href="/" className="btn btn-secondary btn-lg">
          Go home
        </Link>
      </div>
    </main>
  );
}
