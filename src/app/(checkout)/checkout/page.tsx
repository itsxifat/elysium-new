import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CheckoutForm } from '@/components/store/CheckoutForm';
import { getCurrentUser } from '@/lib/auth';
import { loadBag } from '@/lib/cart';
import { db } from '@/lib/db';
import { checkDiscount, toRule } from '@/lib/discounts';
import { readOwnerKey } from '@/lib/owner';
import { pricingFrom, getSettingsFresh } from '@/lib/settings';

export const metadata: Metadata = { title: 'Checkout', robots: { index: false, follow: false } };

export default async function CheckoutPage() {
  const [ownerKey, user, settings] = await Promise.all([readOwnerKey(), getCurrentUser(), getSettingsFresh()]);
  const bag = await loadBag(ownerKey);
  const buyable = bag.lines.filter((l) => l.available && l.stock > 0);
  if (!buyable.length || buyable.length !== bag.lines.length) redirect('/bag');

  let discount = null;
  if (bag.discount && !bag.discountError) {
    const check = await checkDiscount(bag.discount.code, bag.totals.subtotal);
    if (check.ok) discount = toRule(check.discount);
  }
  const addresses = user
    ? await db.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] })
    : [];

  return (
    <CheckoutForm
      lines={buyable.map((l) => ({
        id: l.id,
        name: l.name,
        colour: l.colour,
        colourHex: l.colourHex,
        size: l.size,
        price: l.price,
        quantity: Math.min(l.quantity, l.stock),
        image: l.image,
      }))}
      pricing={pricingFrom(settings)}
      payments={{
        cod: settings.codEnabled,
        bkash: settings.bkashEnabled,
        nagad: settings.nagadEnabled,
        card: settings.cardEnabled,
        codMaxTotal: settings.codMaxTotal,
      }}
      discount={discount}
      user={user ? { email: user.email, name: user.name, newsletter: user.newsletter } : null}
      addresses={addresses.map((a) => ({
        id: a.id,
        name: a.name,
        line1: a.line1,
        line2: a.line2,
        city: a.city,
        region: a.region,
        postcode: a.postcode,
        country: a.country,
        phone: a.phone,
      }))}
    />
  );
}
