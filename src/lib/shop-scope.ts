import { CATEGORIES, categoryById } from './taxonomy';
import { slugify } from './utils';

// Clean, indexable listing URLs:
//   /shop/all · /shop/new · /shop/women · /shop/men/knitwear · /shop/women/outerwear/coats
export type ShopScope = {
  path: string;
  department: 'all' | 'new' | 'women' | 'men';
  gender?: 'women' | 'men';
  newOnly: boolean;
  category?: string;
  subcategory?: string;
  title: string;
  description: string;
  crumbs: { label: string; href?: string }[];
  subnav: { label: string; href: string; current: boolean }[];
};

const DEPARTMENTS = {
  all: { label: 'All clothing', blurb: 'The full Elysium wardrobe: outerwear, tailoring, knitwear and the pieces between.' },
  new: { label: 'New in', blurb: 'The latest arrivals from the studio, added through the season.' },
  women: { label: 'Women', blurb: 'Considered pieces for women, in black, white and every shade between.' },
  men: { label: 'Men', blurb: 'Considered pieces for men, cut to be worn for years.' },
} as const;

const CATEGORY_BLURBS: Record<string, string> = {
  outerwear: 'Coats, jackets and overshirts, cut to layer through the season.',
  tailoring: 'Soft-shouldered tailoring in wool and wool blends.',
  knitwear: 'Merino, cashmere and lambswool knits, made to last.',
  shirting: 'Poplin, oxford and twill shirting with clean, precise lines.',
  trousers: 'Wide and tailored trousers with a deliberate drape.',
  jersey: 'Heavyweight cotton jersey: T-shirts and sweatshirts.',
  accessories: 'Scarves and finishing pieces in natural fibres.',
};

export function parseShopSegments(segments: string[] | undefined): ShopScope | null {
  const [dep = 'all', cat, sub, ...rest] = segments ?? [];
  if (rest.length) return null;
  if (!(dep in DEPARTMENTS)) return null;
  const department = dep as ShopScope['department'];
  const category = cat ? categoryById(cat) : undefined;
  if (cat && !category) return null;
  const subLabel = sub ? category?.subs.find((s) => slugify(s) === sub) : undefined;
  if (sub && !subLabel) return null;

  const depLabel = DEPARTMENTS[department].label;
  const base = `/shop/${department}`;
  const path = [base, category?.id, sub].filter(Boolean).join('/');
  const gender = department === 'women' || department === 'men' ? department : undefined;

  const prefix = gender ? `${depLabel}’s ` : department === 'new' ? 'New ' : '';
  const title = subLabel
    ? `${prefix}${subLabel.toLowerCase()}`.replace(/^./, (c) => c.toUpperCase())
    : category
      ? `${prefix}${category.label.toLowerCase()}`.replace(/^./, (c) => c.toUpperCase())
      : depLabel;

  const crumbs: ShopScope['crumbs'] = [{ label: 'Home', href: '/' }, { label: depLabel, href: base }];
  if (category) crumbs.push({ label: category.label, href: `${base}/${category.id}` });
  if (subLabel) crumbs.push({ label: subLabel });
  crumbs[crumbs.length - 1] = { label: crumbs[crumbs.length - 1]!.label };

  const subnav = category
    ? [
        { label: 'All', href: `${base}/${category.id}`, current: !subLabel },
        ...category.subs.map((s) => ({ label: s, href: `${base}/${category.id}/${slugify(s)}`, current: s === subLabel })),
      ]
    : [
        { label: 'All', href: base, current: true },
        ...CATEGORIES.map((c) => ({ label: c.label, href: `${base}/${c.id}`, current: false })),
      ];

  return {
    path,
    department,
    gender,
    newOnly: department === 'new',
    category: category?.id,
    subcategory: subLabel,
    title,
    description: category ? CATEGORY_BLURBS[category.id]! : DEPARTMENTS[department].blurb,
    crumbs,
    subnav,
  };
}

/** Every listing URL, for the sitemap. */
export function allShopPaths(): string[] {
  const out: string[] = [];
  for (const dep of Object.keys(DEPARTMENTS)) {
    out.push(`/shop/${dep}`);
    for (const c of CATEGORIES) {
      out.push(`/shop/${dep}/${c.id}`);
      for (const s of c.subs) out.push(`/shop/${dep}/${c.id}/${slugify(s)}`);
    }
  }
  return out;
}
