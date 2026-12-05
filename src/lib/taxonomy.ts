export const GENDERS = [
  { id: 'women', label: 'Women' },
  { id: 'men', label: 'Men' },
] as const;
export type Gender = 'women' | 'men' | 'unisex';

export const CATEGORIES = [
  { id: 'panjabi-kurta', label: 'Panjabi & Kurta', subs: ['Panjabi', 'Kurta'] },
  { id: 'outerwear', label: 'Outerwear', subs: ['Jackets', 'Overshirts'] },
  { id: 'tailoring', label: 'Tailoring', subs: ['Blazers', 'Waistcoats'] },
  { id: 'shirting', label: 'Shirting', subs: ['Shirts'] },
  { id: 'trousers', label: 'Trousers', subs: ['Wide leg', 'Tailored'] },
  { id: 'knitwear', label: 'Knitwear', subs: ['Crew necks', 'Polos'] },
  { id: 'jersey', label: 'Jersey', subs: ['T-shirts'] },
  { id: 'accessories', label: 'Accessories', subs: ['Stoles', 'Shawls'] },
] as const;

export function categoryById(id: string) {
  return CATEGORIES.find((c) => c.id === id);
}

export function categoryByLabel(label: string) {
  return CATEGORIES.find((c) => c.label.toLowerCase() === label.toLowerCase());
}

export function genderLabel(g: string): string {
  return g === 'women' ? 'Women' : g === 'men' ? 'Men' : 'Unisex';
}

const SIZE_ORDER = [
  'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL',
  '24', '26', '28', '30', '32', '34', '36', '38', '40', '42', '44',
  'One size',
];

export function sortSizes<T extends string>(sizes: T[]): T[] {
  return [...sizes].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a);
    const ib = SIZE_ORDER.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib) || a.localeCompare(b);
  });
}

export const FIT_LABELS: Record<number, string> = {
  1: 'Runs small',
  2: 'Slightly small',
  3: 'True to size',
  4: 'Slightly large',
  5: 'Runs large',
};

export const LOW_STOCK = 5;
