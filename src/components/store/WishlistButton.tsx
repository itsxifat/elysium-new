'use client';

import { useOptimistic, useTransition } from 'react';
import { toggleWishlist } from '@/actions/wishlist';
import { HeartIcon } from '@/components/icons';
import { cn } from '@/lib/utils';
import { patchSession, toast, useSession } from './session';

export function WishlistButton({
  productId,
  name,
  dark = false,
  variant = 'icon',
  className,
}: {
  productId: string;
  name: string;
  dark?: boolean;
  variant?: 'icon' | 'button';
  className?: string;
}) {
  const session = useSession();
  const saved = session?.wishlist.includes(productId) ?? false;
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [, startTransition] = useTransition();

  function onClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    startTransition(async () => {
      setOptimistic(!saved);
      const res = await toggleWishlist(productId);
      if (res.ok) {
        patchSession({ wishlist: res.ids });
        toast(res.saved ? `${name} saved.` : `${name} removed from saved pieces.`, res.saved ? { href: '/wishlist', label: 'View saved' } : undefined);
      } else {
        toast('We couldn’t update your saved pieces. Please try again.');
      }
    });
  }

  if (variant === 'button') {
    return (
      <button type="button" onClick={onClick} aria-pressed={optimistic} className={cn('btn btn-secondary btn-lg', className)}>
        <HeartIcon size={16} filled={optimistic} />
        {optimistic ? 'Saved' : 'Save'}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={optimistic ? `Remove ${name} from saved pieces` : `Save ${name}`}
      aria-pressed={optimistic}
      className={cn('icon-btn', dark ? 'text-paper' : 'text-ink', className)}
    >
      <HeartIcon filled={optimistic} />
    </button>
  );
}
