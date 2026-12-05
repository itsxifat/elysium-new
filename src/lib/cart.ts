import 'server-only';
import { db } from './db';
import { checkDiscount, describeDiscount, toRule } from './discounts';
import { computeTotals, type ShippingMethod, type Totals } from './pricing';
import { getSettingsFresh, pricingFrom } from './settings';

export type BagLine = {
  id: string;
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  colour: string;
  colourHex: string;
  size: string;
  sku: string;
  price: number;
  quantity: number;
  stock: number;
  available: boolean;
  image: string | null;
  imageAlt: string;
  saved: boolean;
};

export type Bag = {
  lines: BagLine[];
  saved: BagLine[];
  totals: Totals;
  discount: { code: string; label: string; type: string } | null;
  discountError: string | null;
  count: number;
};

export async function loadBag(ownerKey: string | null, method: ShippingMethod = 'standard'): Promise<Bag> {
  const settings = await getSettingsFresh();
  const pricing = pricingFrom(settings);
  const empty: Bag = { lines: [], saved: [], totals: computeTotals([], pricing), discount: null, discountError: null, count: 0 };
  if (!ownerKey) return empty;

  const cart = await db.cart.findUnique({
    where: { ownerKey },
    include: {
      items: {
        orderBy: { createdAt: 'asc' },
        include: {
          variant: {
            include: { product: { include: { images: { orderBy: { position: 'asc' } } } } },
          },
        },
      },
    },
  });
  if (!cart) return empty;

  const all: BagLine[] = cart.items.map((i) => {
    const v = i.variant;
    const p = v.product;
    const img = p.images.find((im) => im.colour === v.colour) ?? p.images.find((im) => !im.colour) ?? null;
    return {
      id: i.id,
      variantId: v.id,
      productId: p.id,
      slug: p.slug,
      name: p.name,
      colour: v.colour,
      colourHex: v.colourHex,
      size: v.size,
      sku: v.sku,
      price: p.price,
      quantity: i.quantity,
      stock: v.stock,
      available: p.status === 'active',
      image: img?.url ?? null,
      imageAlt: img?.alt || `${p.name} in ${v.colour}`,
      saved: i.saved,
    };
  });

  const lines = all.filter((l) => !l.saved);
  const buyable = lines.filter((l) => l.available && l.stock > 0).map((l) => ({ ...l, quantity: Math.min(l.quantity, l.stock) }));
  const subtotal = buyable.reduce((s, l) => s + l.price * l.quantity, 0);

  let discount: Bag['discount'] = null;
  let discountError: string | null = null;
  let rule = null;
  if (cart.discountCode) {
    const check = await checkDiscount(cart.discountCode, subtotal);
    if (check.ok) {
      rule = toRule(check.discount);
      discount = { code: check.discount.code, label: describeDiscount(check.discount), type: check.discount.type };
    } else {
      discountError = check.error;
      discount = { code: cart.discountCode, label: '', type: '' };
    }
  }

  return {
    lines,
    saved: all.filter((l) => l.saved),
    totals: computeTotals(buyable, pricing, method, rule),
    discount,
    discountError,
    count: lines.reduce((s, l) => s + l.quantity, 0),
  };
}

export async function bagCount(ownerKey: string | null): Promise<number> {
  if (!ownerKey) return 0;
  const r = await db.cartItem.aggregate({ where: { cart: { ownerKey }, saved: false }, _sum: { quantity: true } });
  return r._sum.quantity ?? 0;
}
