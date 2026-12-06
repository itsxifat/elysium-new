'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { CloseIcon, SearchIcon } from '@/components/icons';
import { ProductImage } from '@/components/ui';
import { formatMoney } from '@/lib/money';

type Result = { id: string; slug: string; name: string; price: number; category: string; image: string | null; tone: string };

const SUGGESTIONS = ['Panjabi', 'Linen kurta', 'Blazer', 'Shawl', 'Black'];

export function SearchPanel({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => inputRef.current?.focus(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const term = q.trim();
    setActive(-1);
    if (term.length < 2) {
      setResults([]);
      setTotal(0);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d: { results: Result[]; total: number }) => {
          setResults(d.results ?? []);
          setTotal(d.total ?? 0);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 160);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (active >= 0 && results[active]) {
      router.push(`/products/${results[active].slug}`);
      return;
    }
    const term = q.trim();
    if (term) router.push(`/search?q=${encodeURIComponent(term)}`);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(-1, a - 1));
    }
  }

  const term = q.trim();
  return (
    <div id="site-search" className="border-t border-hairline bg-paper">
      <div className="px-gutter mx-auto max-w-[1440px] pt-4 pb-8 md:pt-6 md:pb-10">
        <form role="search" onSubmit={submit} className="flex items-center gap-4 border-b border-ink">
          <SearchIcon size={18} />
          <label htmlFor="site-search-input" className="sr-only">
            Search Elysium
          </label>
          <input
            ref={inputRef}
            id="site-search-input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search panjabi, kurta…"
            autoComplete="off"
            maxLength={60}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            className="h-14 min-w-0 flex-1 bg-transparent text-[20px] tracking-[-0.01em] outline-none"
          />
          <button type="button" onClick={onClose} className="icon-btn" aria-label="Close search">
            <CloseIcon />
          </button>
        </form>

        {term.length < 2 ? (
          <div className="rail mt-6 flex flex-wrap items-center gap-2 max-md:mt-4 max-md:flex-nowrap max-md:gap-1.5">
            <span className="mr-2 text-[12px] whitespace-nowrap text-graphite">Popular</span>
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className="opt h-9 text-[12px]" onClick={() => setQ(s)}>
                {s}
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-6" aria-live="polite">
            {results.length === 0 && !loading ? (
              <p className="text-[14px] text-graphite">
                Nothing matches “{term}”. Try a garment, fabric or colour.
              </p>
            ) : (
              <>
                <ul id={listId} role="listbox" aria-label="Search suggestions" className="grid grid-cols-2 gap-4 md:grid-cols-6">
                  {results.map((r, i) => (
                    <li key={r.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
                      <Link
                        href={`/products/${r.slug}`}
                        className={`group flex flex-col gap-2.5 ${i === active ? 'outline-2 outline-offset-4 outline-ink' : ''}`}
                      >
                        <ProductImage src={r.image} alt={r.name} tone={r.tone} sizes="200px" className="aspect-[3/4]" />
                        <span className="text-[13px] font-medium">{r.name}</span>
                        <span className="tabular -mt-1.5 text-[12px] text-graphite">{formatMoney(r.price)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {total > 0 ? (
                  <Link href={`/search?q=${encodeURIComponent(term)}`} className="link mt-6 inline-flex min-h-11 items-center">
                    See all {total} results
                  </Link>
                ) : null}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
