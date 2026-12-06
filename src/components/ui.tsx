import Image from 'next/image';
import Link from 'next/link';
import type { ChipTone } from '@/lib/order-status';
import { placeholderStyle } from '@/lib/tones';
import { cn } from '@/lib/utils';

export function Logo({ tone = 'black', className, priority }: { tone?: 'black' | 'white'; className?: string; priority?: boolean }) {
  return (
    <Image
      src={tone === 'white' ? '/brand/logo-white.png' : '/brand/logo-black.png'}
      alt="Elysium"
      width={588}
      height={120}
      priority={priority}
      unoptimized
      className={cn('block h-[22px] w-auto', className)}
    />
  );
}

export function Mark({ tone = 'black', size = 40, className }: { tone?: 'black' | 'white'; size?: number; className?: string }) {
  return (
    <Image
      src={tone === 'white' ? '/brand/mark-white.png' : '/brand/mark-black.png'}
      alt=""
      width={size}
      height={size}
      unoptimized
      className={cn('block', className)}
    />
  );
}

export function Chip({ tone, children, className }: { tone: ChipTone; children: React.ReactNode; className?: string }) {
  return <span className={cn('chip', `chip-${tone}`, className)}>{children}</span>;
}

/** Ratings are drawn as squares, never stars. */
export function RatingSquares({ value, size = 10, label = true }: { value: number; size?: number; label?: boolean }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className="inline-flex items-center gap-[3px]" role={label ? 'img' : undefined} aria-label={label ? `Rated ${value.toFixed(1)} out of 5` : undefined} aria-hidden={label ? undefined : true}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = rounded >= i ? 1 : rounded >= i - 0.5 ? 0.5 : 0;
        return (
          <span
            key={i}
            className="block rounded-full"
            style={{
              width: size,
              height: size,
              background:
                fill === 1 ? '#111111' : fill === 0.5 ? 'linear-gradient(90deg, #111111 50%, #D4D2CE 50%)' : '#D4D2CE',
            }}
          />
        );
      })}
    </span>
  );
}

/** Product imagery: a real photo when uploaded, otherwise a studio-gradient placeholder in the garment's tone. */
export function ProductImage({
  src,
  alt,
  tone = '#D9D5CE',
  sizes,
  priority,
  className,
  label,
}: {
  src: string | null | undefined;
  alt: string;
  tone?: string;
  sizes: string;
  priority?: boolean;
  className?: string;
  label?: string;
}) {
  return (
    <div className={cn('ph', className)} style={src ? undefined : placeholderStyle(tone)}>
      {src ? (
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <span role="img" aria-label={alt} className="absolute inset-0">
          {label ? <span className="absolute bottom-4 left-4 text-[12px] text-mute">{label}</span> : null}
        </span>
      )}
    </div>
  );
}

export function Swatch({ hex, size = 8 }: { hex: string; size?: number }) {
  const light = /^#?(f|e)[0-9a-f](f|e)[0-9a-f](f|e)[0-9a-f]$/i.test(hex);
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full"
      style={{ width: size, height: size, background: hex, boxShadow: light ? 'inset 0 0 0 1px #C9C9C9' : undefined }}
    />
  );
}

export function Breadcrumbs({ items, dark = false }: { items: { label: string; href?: string }[]; dark?: boolean }) {
  return (
    // Phones skip the trail: it costs a line, and the back gesture does the same job.
    <nav aria-label="Breadcrumb" className={cn('text-[12px] max-md:hidden', dark ? 'text-ash' : 'text-graphite')}>
      <ol className="flex flex-wrap items-center gap-2">
        {items.map((item, i) => (
          <li key={i} className="flex items-center gap-2">
            {item.href ? (
              <Link href={item.href} className={cn('link-u', dark ? 'hover:text-paper' : 'hover:text-ink')}>
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className={dark ? 'text-paper' : 'text-ink'}>
                {item.label}
              </span>
            )}
            {i < items.length - 1 ? <span aria-hidden="true">/</span> : null}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="error-text">
      {message}
    </p>
  );
}

export function FormMessage({ state }: { state: { ok?: boolean; message?: string } | undefined }) {
  if (!state?.message) return null;
  return (
    <p role={state.ok ? 'status' : 'alert'} className={cn('notice', state.ok ? 'notice-success' : 'notice-error')}>
      {state.message}
    </p>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-card bg-bone px-6 py-20 text-center">
      <Mark size={32} />
      <h2 className="text-[22px] tracking-[-0.02em]">{title}</h2>
      {body ? <p className="max-w-[44ch] text-[14px] leading-relaxed text-graphite">{body}</p> : null}
      {action}
    </div>
  );
}
