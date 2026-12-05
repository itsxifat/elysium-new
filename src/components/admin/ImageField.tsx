'use client';

import Image from 'next/image';
import { useId, useRef, useState } from 'react';
import { FieldError } from '@/components/ui';
import { cn } from '@/lib/utils';

/** One image slot: preview, upload (sniffed and stored by /api/upload) and remove. Submits its path as `name`. */
export function ImageField({
  name,
  label,
  value,
  ratio = '4/5',
  help,
  error,
  onChange,
}: {
  name: string;
  label: string;
  value: string;
  ratio?: string;
  help?: string;
  error?: string;
  onChange?: (url: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(value);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  function set(next: string) {
    setUrl(next);
    onChange?.(next);
  }

  async function upload(file: File) {
    setBusy(true);
    setProblem('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload?scope=admin', { method: 'POST', body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) setProblem(data.error ?? 'That image couldn’t be uploaded.');
      else set(data.url);
    } catch {
      setProblem('That image couldn’t be uploaded.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="label mb-0" id={`${id}-label`}>
        {label}
      </span>
      <div className="flex items-start gap-4">
        <div className={cn('relative w-28 shrink-0 overflow-hidden rounded-control bg-mist', busy && 'opacity-60')} style={{ aspectRatio: ratio }}>
          {url ? <Image src={url} alt="" fill sizes="112px" className="object-cover" /> : <span className="absolute inset-0 grid place-items-center text-[11px] text-graphite">No image</span>}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-secondary h-9 text-[12px]" disabled={busy} onClick={() => input.current?.click()} aria-describedby={`${id}-label`}>
              {busy ? 'Uploading…' : url ? 'Replace' : 'Upload'}
            </button>
            {url ? (
              <button type="button" className="btn btn-quiet h-9 text-[12px]" disabled={busy} onClick={() => set('')}>
                Remove
              </button>
            ) : null}
          </div>
          <span className="truncate text-[11px] text-graphite" title={url}>
            {url || 'JPEG, PNG or WebP, up to 6 MB'}
          </span>
          {help ? <span className="text-[12px] text-graphite">{help}</span> : null}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(ev) => {
          const f = ev.target.files?.[0];
          if (f) void upload(f);
          ev.target.value = '';
        }}
      />
      <input type="hidden" name={name} value={url} />
      <FieldError id={`${id}-error`} message={problem || error} />
    </div>
  );
}
