// Seeds a realistic Elysium store for Bangladesh: catalogue in taka, customers across the
// country, ~6 months of orders (cash on delivery, bKash, Nagad, cards), a stock ledger with
// suppliers and purchase orders, CRM notes and tasks, reviews and daily traffic analytics.
// Deterministic: every run produces the same store.
// Safe to re-run: if the catalogue already exists it only makes sure the admin account, the hero
// slides and the home page images are there.
// To start over: npm run db:reset
//
// Demo phone numbers are fictional. Don't call or message them.

import { randomBytes, scrypt as scryptCb } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { PrismaClient } from '@prisma/client';
import { zoneFor } from '../src/lib/bd';
import { computeTotals, type DiscountRule, type ShippingMethod } from '../src/lib/pricing';

const db = new PrismaClient();

// SEED_MODE=catalogue seeds a live store: admin, settings, suppliers, collections, products and
// opening stock. It skips the demo customers, orders, reviews, CRM and traffic history.
const CATALOGUE_ONLY = process.env.SEED_MODE === 'catalogue';
const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

// ---------------------------------------------------------------- randomness and time

let seed = 20261203;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
const chance = (p: number) => rand() < p;
function weighted<T>(items: readonly (readonly [T, number])[]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of items) {
    r -= w;
    if (r <= 0) return v;
  }
  return items[items.length - 1]![0];
}

const DAY = 86_400_000;
const HOUR = 3_600_000;
const NOW = Date.now();
const DHAKA = 6 * HOUR; // UTC+6, no daylight saving
const TODAY = Math.floor((NOW + DHAKA) / DAY); // Dhaka day number
const dayStart = (d: number) => (TODAY - d) * DAY - DHAKA; // Dhaka midnight, d days ago, as UTC ms
const weekday = (d: number) => (TODAY - d + 4) % 7; // 0 Sun … 5 Fri
const daysAgo = (d: number, jitterHours = 0) => new Date(NOW - d * DAY - Math.floor(rand() * jitterHours * HOUR));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const code = (s: string) => s.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3);
const taka = (n: number) => `৳${(n / 100).toLocaleString('en-IN')}`;

// Online shopping in Bangladesh peaks late in the evening.
const HOUR_WEIGHTS = [3, 2, 1, 0.6, 0.4, 0.4, 0.5, 1, 2, 3, 4, 5, 5, 5, 4.5, 4.5, 5, 6, 6.5, 7.5, 9, 10, 9, 6].map((w, h) => [h, w] as const);

// ---------------------------------------------------------------- catalogue

const C = {
  black: ['Black', '#111111'],
  ivory: ['Ivory', '#F2EFE8'],
  stone: ['Stone', '#CBC5BC'],
  charcoal: ['Charcoal', '#3A3A3A'],
  grey: ['Grey melange', '#9B9893'],
  white: ['White', '#FAFAF8'],
  oat: ['Oat', '#D8CFC0'],
  ecru: ['Ecru', '#E8E2D6'],
  paleGrey: ['Pale grey', '#D9D9D6'],
} as const;

const W_TOPS = ['XS', 'S', 'M', 'L', 'XL'];
const M_TOPS = ['S', 'M', 'L', 'XL', 'XXL'];
const U_TOPS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const W_WAIST = ['26', '28', '30', '32', '34'];
const M_WAIST = ['28', '30', '32', '34', '36'];
const ONE = ['One size'];

const SUPPLIERS = [
  { key: 'linen', name: 'Rupganj Linen Mill', contactName: 'Mahbub Alam', email: 'orders@rupganj-linen.example', address: 'Rupganj, Narayanganj', leadTimeDays: 21 },
  { key: 'knit', name: 'Tongi Knit Studio', contactName: 'Sharmin Akter', email: 'studio@tongi-knit.example', address: 'Tongi, Gazipur', leadTimeDays: 14 },
  { key: 'tailor', name: 'Mirpur Tailoring Works', contactName: 'Abdul Karim', email: 'works@mirpur-tailoring.example', address: 'Mirpur 11, Dhaka', leadTimeDays: 18 },
  { key: 'loom', name: 'Tangail Handloom Collective', contactName: 'Rina Das', email: 'hello@tangail-handloom.example', address: 'Pathrail, Tangail', leadTimeDays: 25 },
  { key: 'shirt', name: 'Savar Shirting Co.', contactName: 'Tanvir Hasan', email: 'sales@savar-shirting.example', address: 'Savar, Dhaka', leadTimeDays: 12 },
] as const;
type SupplierKey = (typeof SUPPLIERS)[number]['key'];

type Seed = {
  name: string;
  gender: 'women' | 'men' | 'unisex';
  category: string;
  sub: string;
  price: number;
  cost: number;
  compareAt?: number;
  colours: (readonly [string, string])[];
  sizes: string[];
  collections: string[];
  age: number; // days since it was added
  badge?: string;
  status?: 'active' | 'draft' | 'archived';
  popularity: number;
  supplier: SupplierKey;
  description: string;
  details: string[];
  sizeFit: string;
  composition: string;
  care: string;
  tags: string;
};

const PRODUCTS: Seed[] = [
  {
    name: 'Linen Column Kurta',
    gender: 'women',
    category: 'Panjabi & Kurta',
    sub: 'Kurta',
    price: 680000,
    cost: 220000,
    colours: [C.ivory, C.black],
    sizes: W_TOPS,
    collections: ['collection-01', 'the-festive-edit'],
    age: 12,
    badge: 'New',
    popularity: 2.6,
    supplier: 'linen',
    description:
      'A long, straight kurta in washed Bangladeshi linen with a narrow band collar and deep side slits. Cut to fall cleanly from the shoulder, so it reads as one long line over wide trousers.',
    details: ['Band collar with concealed placket', 'Side slits to the hip', 'Three-quarter sleeves with a turned cuff', 'Falls to mid-calf'],
    sizeFit: 'Relaxed through the body. Take your usual size. The model is 168 cm and wears S.',
    composition: '100% linen, woven in Narayanganj.',
    care: 'Machine wash cold, gentle cycle. Iron while slightly damp.',
    tags: 'linen, kurta, long, summer, eid',
  },
  {
    name: 'Silk-Blend Long Kurta',
    gender: 'women',
    category: 'Panjabi & Kurta',
    sub: 'Kurta',
    price: 1250000,
    cost: 430000,
    colours: [C.black, C.stone],
    sizes: W_TOPS,
    collections: ['the-festive-edit'],
    age: 44,
    popularity: 1.6,
    supplier: 'loom',
    description:
      'An evening kurta in a fluid silk and cotton blend with a soft sheen. A mandarin collar and covered buttons keep it quiet; the length and the drape do the rest.',
    details: ['Mandarin collar', 'Covered button placket', 'Full-length sleeves', 'Side slits', 'Lined to the hip'],
    sizeFit: 'Regular fit. Take your usual size.',
    composition: '60% silk, 40% cotton. Lining: 100% cotton voile.',
    care: 'Dry clean only.',
    tags: 'silk, kurta, festive, wedding, puja, eid',
  },
  {
    name: 'Relaxed Tailored Blazer',
    gender: 'women',
    category: 'Tailoring',
    sub: 'Blazers',
    price: 1480000,
    cost: 520000,
    colours: [C.black, C.ivory],
    sizes: W_TOPS,
    collections: ['collection-01', 'the-winter-edit'],
    age: 26,
    badge: 'New',
    popularity: 1.4,
    supplier: 'tailor',
    description:
      'A single-breasted blazer with a lengthened body and a soft, unpadded shoulder. Made in a light wool twill that drapes rather than holds, so it wears as easily over a T-shirt as over a kurta.',
    details: ['Single button fastening', 'Flap pockets', 'Half-lined', 'Working cuff buttons'],
    sizeFit: 'Relaxed fit with a longer body. Take your usual size.',
    composition: '100% wool. Lining: 100% cupro.',
    care: 'Dry clean only.',
    tags: 'blazer, tailoring, workwear, winter',
  },
  {
    name: 'Wide-Leg Linen Trousers',
    gender: 'women',
    category: 'Trousers',
    sub: 'Wide leg',
    price: 540000,
    cost: 170000,
    colours: [C.black, C.stone],
    sizes: W_WAIST,
    collections: ['collection-01', 'essentials'],
    age: 150,
    popularity: 2.2,
    supplier: 'linen',
    description: 'High-rise trousers with a single pleat and a full, straight leg. Breathable linen for Dhaka’s long summer, and wide enough to wear under a kurta.',
    details: ['Single front pleat', 'Hook and bar fastening', 'Side slip pockets', 'Pressed crease'],
    sizeFit: 'True to size. The inseam is 80 cm.',
    composition: '100% linen.',
    care: 'Machine wash cold. Iron while damp.',
    tags: 'trousers, wide leg, linen, pleated',
  },
  {
    name: 'Fine Merino Crew Neck',
    gender: 'women',
    category: 'Knitwear',
    sub: 'Crew necks',
    price: 790000,
    cost: 260000,
    colours: [C.ivory, C.grey, C.black],
    sizes: W_TOPS,
    collections: ['the-winter-edit', 'essentials'],
    age: 62,
    popularity: 1.7,
    supplier: 'knit',
    description: 'A fine-gauge crew neck in extra-fine merino, light enough for a Dhaka winter evening and fine enough to wear under a blazer.',
    details: ['Fully fashioned', 'Ribbed collar, cuffs and hem', 'Slightly dropped shoulder'],
    sizeFit: 'Regular fit. Take your usual size.',
    composition: '100% extra-fine merino wool.',
    care: 'Hand wash cold. Dry flat in the shade.',
    tags: 'merino, sweater, knit, winter, layering',
  },
  {
    name: 'Poplin Oversized Shirt',
    gender: 'women',
    category: 'Shirting',
    sub: 'Shirts',
    price: 460000,
    cost: 140000,
    colours: [C.white, C.black],
    sizes: W_TOPS,
    collections: ['essentials'],
    age: 172,
    popularity: 2.1,
    supplier: 'shirt',
    description: 'A generous shirt in crisp cotton poplin with a long, curved hem. Wear it open over a T-shirt or buttoned and half-tucked.',
    details: ['Dropped shoulder', 'Mother-of-pearl buttons', 'Curved hem', 'Single chest pocket'],
    sizeFit: 'Oversized. Size down for a closer fit.',
    composition: '100% cotton poplin.',
    care: 'Machine wash at 30°C.',
    tags: 'shirt, poplin, cotton, white shirt',
  },
  {
    name: 'Cropped Cotton Jacket',
    gender: 'women',
    category: 'Outerwear',
    sub: 'Jackets',
    price: 980000,
    cost: 330000,
    colours: [C.black],
    sizes: W_TOPS,
    collections: ['collection-01'],
    age: 9,
    badge: 'New',
    popularity: 1.5,
    supplier: 'tailor',
    description: 'A boxy, cropped jacket in heavy brushed cotton with a stand collar and snap fastening. The weight a Dhaka winter actually needs.',
    details: ['Stand collar', 'Concealed snap fastening', 'Two patch pockets', 'Unlined'],
    sizeFit: 'Boxy and cropped. Take your usual size.',
    composition: '100% cotton.',
    care: 'Machine wash cold, inside out.',
    tags: 'jacket, cotton, cropped, winter',
  },
  {
    name: 'Handwoven Cotton Stole',
    gender: 'women',
    category: 'Accessories',
    sub: 'Stoles',
    price: 320000,
    cost: 90000,
    colours: [C.ivory, C.black],
    sizes: ONE,
    collections: ['the-festive-edit'],
    age: 96,
    popularity: 1.8,
    supplier: 'loom',
    description: 'A fine cotton stole handwoven on a pit loom in Tangail, finished with a short twisted fringe. Light enough for summer, long enough to wear as an orna.',
    details: ['Handwoven', 'Twisted fringe', '200 × 70 cm'],
    sizeFit: 'One size.',
    composition: '100% cotton.',
    care: 'Hand wash cold. Dry in the shade.',
    tags: 'stole, orna, handloom, tangail, cotton',
  },
  {
    name: 'Linen Panjabi',
    gender: 'men',
    category: 'Panjabi & Kurta',
    sub: 'Panjabi',
    price: 750000,
    cost: 240000,
    colours: [C.ivory, C.black, C.stone],
    sizes: M_TOPS,
    collections: ['collection-01', 'the-festive-edit'],
    age: 18,
    badge: 'New',
    popularity: 3.2,
    supplier: 'linen',
    description:
      'A knee-length panjabi in washed linen with a narrow band collar and a short, clean placket. No embroidery, no contrast: the cut and the cloth carry it, from Friday prayers to a wedding.',
    details: ['Band collar', 'Five-button placket', 'Side seam pockets', 'Side slits', 'Knee length'],
    sizeFit: 'Regular fit. Take your usual size. The model is 180 cm and wears M.',
    composition: '100% linen, woven in Narayanganj.',
    care: 'Machine wash cold. Iron while slightly damp.',
    tags: 'panjabi, linen, eid, festive, wedding',
  },
  {
    name: 'Textured Cotton Panjabi',
    gender: 'men',
    category: 'Panjabi & Kurta',
    sub: 'Panjabi',
    price: 590000,
    cost: 185000,
    colours: [C.white, C.charcoal],
    sizes: M_TOPS,
    collections: ['the-festive-edit', 'essentials'],
    age: 132,
    popularity: 2.6,
    supplier: 'loom',
    description: 'An everyday panjabi in a handloom cotton with a slubbed, textured weave that breathes in the heat and softens with every wash.',
    details: ['Band collar', 'Short placket', 'Side seam pockets', 'Knee length'],
    sizeFit: 'Regular fit. Take your usual size.',
    composition: '100% handloom cotton.',
    care: 'Machine wash cold.',
    tags: 'panjabi, cotton, handloom, everyday',
  },
  {
    name: 'Unstructured Wool Blazer',
    gender: 'men',
    category: 'Tailoring',
    sub: 'Blazers',
    price: 1850000,
    cost: 650000,
    colours: [C.charcoal, C.black],
    sizes: M_TOPS,
    collections: ['the-winter-edit'],
    age: 36,
    popularity: 1.1,
    supplier: 'tailor',
    description: 'A soft, unstructured blazer in a light wool hopsack. No padding, half-lined, with patch pockets: tailoring you can wear over a panjabi or a T-shirt.',
    details: ['Two-button fastening', 'Patch pockets', 'Half-lined', 'Single vent'],
    sizeFit: 'Regular fit. Take your usual size.',
    composition: '100% wool. Lining: 100% cupro.',
    care: 'Dry clean only.',
    tags: 'blazer, wool, tailoring, winter, wedding',
  },
  {
    name: 'Linen Camp-Collar Shirt',
    gender: 'men',
    category: 'Shirting',
    sub: 'Shirts',
    price: 490000,
    cost: 150000,
    colours: [C.ecru, C.black],
    sizes: M_TOPS,
    collections: ['collection-01'],
    age: 112,
    popularity: 2.0,
    supplier: 'linen',
    description: 'A short-sleeved camp-collar shirt in washed linen with a straight hem made to be worn untucked.',
    details: ['Camp collar', 'Straight hem', 'Coconut buttons'],
    sizeFit: 'Relaxed fit. Take your usual size.',
    composition: '100% linen.',
    care: 'Machine wash cold.',
    tags: 'shirt, linen, summer, short sleeve',
  },
  {
    name: 'Oxford Button-Down Shirt',
    gender: 'men',
    category: 'Shirting',
    sub: 'Shirts',
    price: 390000,
    cost: 115000,
    colours: [C.white, C.paleGrey],
    sizes: M_TOPS,
    collections: ['essentials'],
    age: 176,
    popularity: 2.4,
    supplier: 'shirt',
    description: 'The office shirt, done properly: a soft cotton oxford with a rolled button-down collar and a back pleat.',
    details: ['Button-down collar', 'Box pleat at the back', 'Single chest pocket'],
    sizeFit: 'Regular fit. Take your usual size.',
    composition: '100% cotton oxford.',
    care: 'Machine wash at 30°C.',
    tags: 'shirt, oxford, cotton, office',
  },
  {
    name: 'Pleated Tailored Trousers',
    gender: 'men',
    category: 'Trousers',
    sub: 'Tailored',
    price: 620000,
    cost: 195000,
    colours: [C.black, C.stone],
    sizes: M_WAIST,
    collections: ['collection-01', 'essentials'],
    age: 140,
    popularity: 1.9,
    supplier: 'tailor',
    description: 'Mid-rise trousers with double forward pleats, a relaxed thigh and a tapered leg finished with turn-ups.',
    details: ['Double forward pleats', 'Side adjusters', 'Turn-ups', 'Pressed crease'],
    sizeFit: 'Relaxed through the thigh. Take your usual waist size.',
    composition: '68% polyester, 30% viscose, 2% elastane. Breathable and crease-resistant.',
    care: 'Machine wash cold.',
    tags: 'trousers, pleated, tailored, office',
  },
  {
    name: 'Wool Overshirt',
    gender: 'men',
    category: 'Outerwear',
    sub: 'Overshirts',
    price: 890000,
    compareAt: 1050000,
    cost: 290000,
    colours: [C.charcoal, C.ecru],
    sizes: M_TOPS,
    collections: ['the-winter-edit'],
    age: 72,
    popularity: 1.6,
    supplier: 'tailor',
    description: 'A brushed wool overshirt with two flap pockets, heavy enough to wear as a jacket on a cool December night.',
    details: ['Two flap chest pockets', 'Horn buttons', 'Curved hem', 'Unlined'],
    sizeFit: 'Relaxed fit, cut to wear over a T-shirt or a knit.',
    composition: '80% wool, 20% polyamide.',
    care: 'Dry clean only.',
    tags: 'overshirt, wool, winter, layering',
  },
  {
    name: 'Knitted Cotton Polo',
    gender: 'men',
    category: 'Knitwear',
    sub: 'Polos',
    price: 420000,
    cost: 130000,
    colours: [C.black, C.ivory],
    sizes: M_TOPS,
    collections: ['essentials'],
    age: 122,
    popularity: 1.8,
    supplier: 'knit',
    description: 'A polo knitted in a fine, open cotton stitch, with an open collar and no buttons.',
    details: ['Open knitted collar', 'Ribbed cuffs and hem', 'Fully fashioned'],
    sizeFit: 'Regular fit. Take your usual size.',
    composition: '100% cotton.',
    care: 'Hand wash cold. Dry flat.',
    tags: 'polo, knit, cotton, summer',
  },
  {
    name: 'Cashmere-Blend Shawl',
    gender: 'unisex',
    category: 'Accessories',
    sub: 'Shawls',
    price: 850000,
    cost: 280000,
    colours: [C.charcoal, C.oat],
    sizes: ONE,
    collections: ['the-winter-edit', 'the-festive-edit'],
    age: 14,
    badge: 'New',
    popularity: 1.7,
    supplier: 'loom',
    description: 'A generous shawl in a soft cashmere and wool blend, woven plain so it drapes over a panjabi or a blazer without fuss.',
    details: ['Plain weave', 'Hand-finished edges', '220 × 100 cm'],
    sizeFit: 'One size.',
    composition: '30% cashmere, 70% wool.',
    care: 'Dry clean only.',
    tags: 'shawl, cashmere, winter, chador',
  },
  {
    name: 'Heavyweight Cotton T-Shirt',
    gender: 'unisex',
    category: 'Jersey',
    sub: 'T-shirts',
    price: 165000,
    cost: 45000,
    colours: [C.white, C.black, C.grey],
    sizes: U_TOPS,
    collections: ['essentials'],
    age: 178,
    popularity: 3.4,
    supplier: 'knit',
    description: 'A boxy T-shirt in dense, combed cotton jersey that holds its shape wash after wash. Knitted and sewn in Gazipur.',
    details: ['Ribbed crew neck', 'Dropped shoulder', 'Boxy fit'],
    sizeFit: 'Boxy fit. Take your usual size, or size down for a closer fit.',
    composition: '100% combed cotton, 240 gsm.',
    care: 'Machine wash at 30°C.',
    tags: 't-shirt, cotton, essentials, basics',
  },
  {
    name: 'Linen Waistcoat',
    gender: 'men',
    category: 'Tailoring',
    sub: 'Waistcoats',
    price: 550000,
    cost: 175000,
    colours: [C.black, C.stone],
    sizes: M_TOPS,
    collections: [],
    age: 3,
    status: 'draft',
    popularity: 0,
    supplier: 'linen',
    description: 'A five-button waistcoat in washed linen, to wear over a panjabi. Arriving for the wedding season.',
    details: ['Five-button front', 'Welt pockets', 'Adjustable back'],
    sizeFit: 'Regular fit.',
    composition: '100% linen.',
    care: 'Dry clean only.',
    tags: 'waistcoat, linen, wedding',
  },
  {
    name: 'Seersucker Camp Shirt',
    gender: 'men',
    category: 'Shirting',
    sub: 'Shirts',
    price: 360000,
    cost: 110000,
    colours: [C.ecru],
    sizes: M_TOPS,
    collections: [],
    age: 200,
    status: 'archived',
    popularity: 0,
    supplier: 'shirt',
    description: 'Last summer’s camp-collar shirt in cotton seersucker.',
    details: ['Camp collar', 'Straight hem'],
    sizeFit: 'Relaxed fit.',
    composition: '100% cotton.',
    care: 'Machine wash at 30°C.',
    tags: 'seersucker, summer, shirt',
  },
];

const COLLECTIONS = [
  { slug: 'collection-01', name: 'Collection 01', description: 'The first collection: linen panjabi and kurta, soft tailoring and fine knitwear in black, ivory and stone.', tone: '#3B3937', position: 0 },
  { slug: 'the-winter-edit', name: 'The Winter Edit', description: 'Wool blazers and overshirts, merino and cashmere-blend shawls, for Bangladesh’s short, cool winter.', tone: '#4A4844', position: 1 },
  { slug: 'the-festive-edit', name: 'The Festive Edit', description: 'Panjabi, kurta and silk-blend pieces for Eid, Puja, weddings and the evenings around them.', tone: '#CBC5BC', position: 2 },
  { slug: 'essentials', name: 'Essentials', description: 'The pieces worn most: T-shirts, shirts, knitwear and trousers, made to be replaced rarely.', tone: '#E4DFD7', position: 3 },
];

const PUBLIC = path.join(process.cwd(), 'public');
const img = (url: string) => (existsSync(path.join(PUBLIC, url)) ? url : '');

// Home page slideshow, one slide per collection. Images from tools/imagegen (Codex), all light at
// the top so the black see-through header reads over every slide.
const HERO_SLIDES = [
  { eyebrow: 'Winter 2026', title: 'Collection 01', body: 'The first collection of the season, now online.', ctaLabel: 'Discover the collection', ctaHref: '/collections/collection-01', image: '/images/banners/hero.jpg', mobileImage: '/images/banners/hero-phone.jpg' },
  { eyebrow: 'Wool and cashmere', title: 'The Winter Edit', body: 'Blazers, overshirts and shawls for Bangladesh’s short, cool winter.', ctaLabel: 'Shop the Winter Edit', ctaHref: '/collections/the-winter-edit', image: '/images/banners/hero-winter.jpg', mobileImage: '/images/banners/hero-winter-phone.jpg' },
  { eyebrow: 'Eid, Puja and weddings', title: 'The Festive Edit', body: 'Panjabi, kurta and silk-blend pieces for the days that matter.', ctaLabel: 'Shop the Festive Edit', ctaHref: '/collections/the-festive-edit', image: '/images/banners/hero-festive.jpg', mobileImage: '/images/banners/hero-festive-phone.jpg' },
  { eyebrow: 'Every day', title: 'Essentials', body: 'Shirts, T-shirts and trousers, made to be worn often and replaced rarely.', ctaLabel: 'Shop Essentials', ctaHref: '/collections/essentials', image: '/images/banners/hero-essentials.jpg', mobileImage: '/images/banners/hero-essentials-phone.jpg' },
];

/**
 * The hero slides and the home page images. Fills only what is missing (no slides yet, or an empty
 * image), so it is safe to run on a live store and never overwrites what the admin has chosen.
 */
async function ensureHomepage() {
  if ((await db.heroSlide.count()) === 0) {
    await db.heroSlide.createMany({ data: HERO_SLIDES.map((h, position) => ({ ...h, image: img(h.image), mobileImage: img(h.mobileImage), position })) });
    console.log(`✓ ${HERO_SLIDES.length} hero slides`);
  }
  const s = await db.storeSettings.findUniqueOrThrow({ where: { id: 1 } });
  const fill: Record<string, string> = {};
  for (const [key, file] of [
    ['heroImage', 'hero'],
    ['lookbookImage', 'lookbook'],
    ['womenImage', 'women'],
    ['menImage', 'men'],
  ] as const) {
    if (!s[key]) fill[key] = img(`/images/banners/${file}.jpg`);
  }
  if (Object.keys(fill).length) {
    await db.storeSettings.update({ where: { id: 1 }, data: fill });
    console.log(`✓ home page images: ${Object.keys(fill).join(', ')}`);
  }
}

// ---------------------------------------------------------------- people and places

const FEMALE = ['Nusrat', 'Ayesha', 'Sadia', 'Tasnim', 'Mehjabin', 'Raisa', 'Fariha', 'Nabila', 'Sumaiya', 'Anika', 'Lamia', 'Ishrat', 'Jannat', 'Sharmin', 'Maliha', 'Tania', 'Proma', 'Nadia', 'Rumana', 'Tisha', 'Farzana', 'Samira', 'Afsana', 'Puja', 'Shreya'];
const MALE = ['Farhan', 'Tahmid', 'Rafi', 'Imran', 'Arif', 'Shakib', 'Zarif', 'Tanvir', 'Rakib', 'Sabbir', 'Adnan', 'Tahsin', 'Mahir', 'Rezwan', 'Asif', 'Fahim', 'Shuvo', 'Arnab', 'Saif', 'Ehsan', 'Nafis', 'Rohan', 'Ayaan', 'Sourav', 'Mithun'];
const SURNAMES = ['Rahman', 'Hossain', 'Ahmed', 'Chowdhury', 'Islam', 'Khan', 'Karim', 'Siddiqui', 'Haque', 'Sarkar', 'Talukder', 'Majumder', 'Bhuiyan', 'Uddin', 'Alam', 'Kabir', 'Ferdous', 'Mahmud', 'Hasan', 'Chowdhury', 'Rahman', 'Ahmed'];
const HINDU_SURNAMES = ['Das', 'Roy', 'Saha', 'Barua', 'Sen', 'Dey', 'Paul'];

// District → weight, [area, postcode] pairs.
const PLACES: { district: string; weight: number; areas: [string, string][] }[] = [
  {
    district: 'Dhaka',
    weight: 52,
    areas: [
      ['Gulshan', '1212'],
      ['Banani', '1213'],
      ['Dhanmondi', '1209'],
      ['Uttara', '1230'],
      ['Mirpur', '1216'],
      ['Mohammadpur', '1207'],
      ['Bashundhara R/A', '1229'],
      ['Baridhara', '1212'],
      ['Lalmatia', '1207'],
      ['Motijheel', '1000'],
      ['Malibagh', '1217'],
      ['Badda', '1212'],
      ['Tejgaon', '1208'],
      ['Khilgaon', '1219'],
      ['Wari', '1203'],
    ],
  },
  { district: 'Chattogram', weight: 12, areas: [['Agrabad', '4100'], ['Khulshi', '4225'], ['Panchlaish', '4203'], ['Halishahar', '4216'], ['GEC Circle', '4000']] },
  { district: 'Gazipur', weight: 6, areas: [['Tongi', '1710'], ['Joydebpur', '1700'], ['Board Bazar', '1704']] },
  { district: 'Narayanganj', weight: 4, areas: [['Fatullah', '1420'], ['Siddhirganj', '1430'], ['Chashara', '1400']] },
  { district: 'Sylhet', weight: 6, areas: [['Zindabazar', '3100'], ['Uposhohor', '3100'], ['Ambarkhana', '3100']] },
  { district: 'Khulna', weight: 3, areas: [['Sonadanga', '9100'], ['Khalishpur', '9000']] },
  { district: 'Rajshahi', weight: 3, areas: [['Shaheb Bazar', '6100'], ['Boalia', '6000']] },
  { district: 'Cumilla', weight: 2.5, areas: [['Kandirpar', '3500']] },
  { district: 'Mymensingh', weight: 2, areas: [['Ganginarpar', '2200']] },
  { district: 'Bogura', weight: 2, areas: [['Satmatha', '5800']] },
  { district: 'Rangpur', weight: 2, areas: [['Jahaj Company More', '5400']] },
  { district: 'Barishal', weight: 2, areas: [['Sadar Road', '8200']] },
  { district: "Cox's Bazar", weight: 1.5, areas: [['Kolatoli', '4700']] },
  { district: 'Jashore', weight: 1, areas: [['Doratana', '7400']] },
  { district: 'Moulvibazar', weight: 1, areas: [['Sreemangal', '3210']] },
];

function fakeMobile() {
  // Fictional: never contact these.
  return `+8801${pick(['3', '5', '6', '7', '8', '9'])}${String(int(0, 99_999_999)).padStart(8, '0')}`;
}

function addressFor(name: string, district?: string) {
  const place = district ? PLACES.find((p) => p.district === district)! : weighted(PLACES.map((p) => [p, p.weight] as const));
  const [area, postcode] = pick(place.areas);
  const line1 =
    area === 'Uttara'
      ? `House ${int(1, 80)}, Road ${int(1, 20)}, Sector ${int(1, 14)}`
      : area.includes('R/A') || area === 'Banani' || area === 'Gulshan' || area === 'Baridhara'
        ? `House ${int(1, 120)}, Road ${int(1, 30)}, Block ${pick(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'K'])}`
        : `House ${int(1, 220)}, Road ${int(1, 40)}`;
  return {
    name,
    line1,
    line2: chance(0.35) ? pick(['Near the mosque', 'Opposite the school', 'Beside the pharmacy', 'Flat 4B', 'Flat 6A', '3rd floor', 'Near the park']) : '',
    city: area,
    region: place.district,
    postcode: chance(0.6) ? postcode : '',
    country: 'Bangladesh',
    phone: fakeMobile(),
  };
}

// ---------------------------------------------------------------- reviews

const REVIEWS: { rating: number; fit: number; title: string; body: string }[] = [
  { rating: 5, fit: 3, title: 'Worth every taka', body: 'The fabric is beautiful and heavier than I expected. Fits true to size and the cut is very clean. I have worn it almost every week since it arrived.' },
  { rating: 5, fit: 3, title: 'Exactly as pictured', body: 'The colour is exactly as in the photos and the finishing is excellent. Seams are clean inside and out. Feels like it will last for years.' },
  { rating: 4, fit: 4, title: 'Lovely, runs a little large', body: 'Beautiful quality and very soft. It runs slightly large, so size down if you are between sizes. The sleeves are a little long for me.' },
  { rating: 5, fit: 3, title: 'Wore it for Eid', body: 'Bought it for Eid and got compliments all day. Breathable even in the afternoon heat, and the colour stayed perfect after washing.' },
  { rating: 4, fit: 2, title: 'Great, but snug in the shoulders', body: 'Gorgeous fabric and a lovely weight. It is a bit snug across the shoulders, so size up if you want room to move.' },
  { rating: 5, fit: 3, title: 'Breathes in the heat', body: 'Finally something premium that actually works in Dhaka weather. Light, breathes well and still looks sharp at the end of the day.' },
  { rating: 3, fit: 4, title: 'Good quality, roomy cut', body: 'Quality is good, but the cut is roomier than I expected and the sleeves are long. I kept it but will have it altered.' },
  { rating: 5, fit: 3, title: 'Beautifully made', body: 'You can feel the quality as soon as you hold it. Fits true to size, drapes well and the colour goes with everything.' },
  { rating: 4, fit: 3, title: 'Simple and well made', body: 'Simple, well made and easy to wear. The material softened after a few washes. Delivery to Chattogram took three days. Would buy again.' },
  { rating: 5, fit: 3, title: 'Better in person', body: 'Even better in person. Paid cash on delivery and checked it in front of the courier. Fit is spot on.' },
  { rating: 2, fit: 1, title: 'Runs very small', body: 'The quality is clearly there, but it runs very small. I usually wear a medium and could barely button it. Exchanged for a size up without any trouble.' },
  { rating: 4, fit: 3, title: 'Quietly perfect', body: 'Quiet, precise and well cut. Exactly what I wanted. One star off only because the price is on the high side.' },
  { rating: 5, fit: 4, title: 'Relaxed in the best way', body: 'Relaxed fit that still looks sharp. The fabric has a lovely weight and hangs straight. Highly recommend.' },
  { rating: 5, fit: 3, title: 'My third one', body: 'This is my third. They hold their shape wash after wash and the black stays black. The fit is consistent every time.' },
  { rating: 2, fit: 5, title: 'Far too long in the sleeve', body: 'The material is lovely but the sleeves came past my knuckles and the body is very boxy. Not for me, sadly.' },
  { rating: 1, fit: 3, title: 'Pilled after two washes', body: 'Started pilling under the arms after the second wash. For this price I expected the fabric to hold up better.' },
  { rating: 3, fit: 2, title: 'Nice, but size up', body: 'Beautiful colour and the fabric feels expensive, but it is cut close. I would size up.' },
];

// ---------------------------------------------------------------- analytics model

const SOURCE_MIX = [
  ['social', 0.36],
  ['direct', 0.22],
  ['organic', 0.18],
  ['paid', 0.13],
  ['email', 0.07],
  ['referral', 0.04],
] as const;
// Session conversion rate by channel (orders / sessions).
const SOURCE_CR: Record<string, number> = { social: 0.011, direct: 0.026, organic: 0.019, paid: 0.014, email: 0.034, referral: 0.016 };
const MOBILE_SHARE: Record<string, number> = { social: 0.88, direct: 0.7, organic: 0.72, paid: 0.84, email: 0.74, referral: 0.66 };
type Device = 'mobile' | 'tablet' | 'desktop';

// ---------------------------------------------------------------- main

type VariantSim = { id: string; productId: string; colour: string; colourHex: string; size: string; sku: string; stock: number; reorder: boolean; reorderPoint: number; reorderQty: number; onOrder: boolean };
type ProductSim = { id: string; slug: string; name: string; price: number; cost: number; category: string; status: string; createdAt: number; popularity: number; supplier: SupplierKey; variants: VariantSim[] };
type Movement = { variantId: string; change: number; reason: string; reference: string; note: string; author: string; createdAt: Date };
type Identity = { name: string; email: string; phone: string; address: ReturnType<typeof addressFor>; userId: string | null; loyalty: number; orders: number; contactId?: string; firstSource?: string };

async function main() {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@elysium.local').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'change-me-please';
  if (!process.env.ADMIN_PASSWORD) console.warn('! ADMIN_PASSWORD is not set; using the default from .env.example. Change it before deploying.');

  await db.storeSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  const adminHash = await hashPassword(adminPassword);
  await db.user.upsert({
    where: { email: adminEmail },
    create: { email: adminEmail, name: 'Studio Admin', passwordHash: adminHash, role: 'admin' },
    update: { role: 'admin' },
  });
  console.log(`✓ Admin account ready: ${adminEmail}`);
  await ensureHomepage();

  if ((await db.product.count()) > 0) {
    console.log('Catalogue already exists, so nothing else was changed. Run `npm run db:reset` to rebuild the demo store.');
    return;
  }

  // ---- suppliers and collections
  const suppliers = new Map<SupplierKey, string>();
  for (const s of SUPPLIERS) {
    const { key, ...data } = s;
    const made = await db.supplier.create({ data: { ...data, phone: '', createdAt: daysAgo(220) } });
    suppliers.set(key, made.id);
  }
  const colBySlug = new Map<string, string>();
  for (const c of COLLECTIONS) {
    const made = await db.collection.create({ data: { ...c, image: img(`/images/banners/${c.slug}.jpg`), banner: img(`/images/banners/${c.slug}-wide.jpg`) } });
    colBySlug.set(c.slug, made.id);
  }

  // ---- products, variants and images
  const movements: Movement[] = [];
  const products: ProductSim[] = [];
  let imageCount = 0;
  for (const [i, p] of PRODUCTS.entries()) {
    const base = `EL-${String(i + 1).padStart(3, '0')}`;
    const created = daysAgo(p.age, 10);
    const pslug = slug(p.name);
    const images: { url: string; alt: string; colour: string; position: number }[] = [];
    for (const [ci, [colour]] of p.colours.entries()) {
      for (const n of [1, 2]) {
        const url = img(`/images/products/${pslug}/${slug(colour)}-${n}.jpg`);
        if (url) images.push({ url, alt: n === 1 ? `${p.name} in ${colour.toLowerCase()}` : `${p.name} in ${colour.toLowerCase()}, detail`, colour, position: ci * 10 + n });
      }
    }
    imageCount += images.length;
    const product = await db.product.create({
      data: {
        name: p.name,
        slug: pslug,
        description: p.description,
        details: p.details.join('\n'),
        sizeFit: p.sizeFit,
        composition: p.composition,
        care: p.care,
        price: p.price,
        compareAt: p.compareAt ?? null,
        cost: p.cost,
        status: p.status ?? 'active',
        gender: p.gender,
        category: p.category,
        subcategory: p.sub,
        sku: base,
        tags: p.tags,
        badge: p.badge ?? '',
        supplierId: suppliers.get(p.supplier)!,
        createdAt: created,
        collections: { connect: p.collections.map((s) => ({ id: colBySlug.get(s)! })) },
        images: { create: images },
        variants: {
          create: p.colours.flatMap(([colour, hex], ci) =>
            p.sizes.map((size, si) => {
              const core = p.sizes.length > 2 && si >= 1 && si <= 3;
              return {
                colour,
                colourHex: hex,
                size,
                sku: `${base}-${code(colour)}-${size === 'One size' ? 'OS' : size}`,
                stock: 0,
                reorderPoint: core ? 4 : 2,
                reorderQty: size === 'One size' ? 16 : core ? 12 : 6,
                position: ci * 100 + si,
              };
            }),
          ),
        },
      },
      include: { variants: true },
    });
    const sim: ProductSim = {
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      cost: p.cost,
      category: product.category,
      status: product.status,
      createdAt: created.getTime(),
      popularity: p.popularity,
      supplier: p.supplier,
      variants: product.variants.map((v, vi) => {
        const edge = v.size === p.sizes[0] || v.size === p.sizes[p.sizes.length - 1];
        const opening = product.status === 'draft' ? 0 : v.size === 'One size' ? int(18, 30) : edge ? int(3, 8) : int(12, 26);
        if (opening > 0) movements.push({ variantId: v.id, change: opening, reason: 'initial', reference: '', note: 'Opening stock', author: 'Studio Admin', createdAt: created });
        // Most sizes are reordered when they run low; some edge sizes are left to sell out.
        return { ...v, stock: opening, reorder: !(edge && chance(0.55)) && vi % 7 !== 3, reorderPoint: v.reorderPoint, reorderQty: v.reorderQty, onOrder: false };
      }),
    };
    products.push(sim);
  }
  const live = products.filter((m) => m.status === 'active');
  const variantById = new Map(products.flatMap((p) => p.variants.map((v) => [v.id, v] as const)));
  console.log(`✓ ${products.length} products, ${products.reduce((n, m) => n + m.variants.length, 0)} variants, ${imageCount} photos`);

  if (CATALOGUE_ONLY) {
    // Opening stock only: one ledger row per variant, so stock and ledger agree from day one.
    await db.stockMovement.createMany({ data: movements.map((m) => ({ ...m, balanceAfter: m.change })) });
    for (const v of variantById.values()) await db.variant.update({ where: { id: v.id }, data: { stock: v.stock } });
    // bKash, Nagad and cards run in test mode (they accept any number and take no money), so a
    // live store starts with cash on delivery only. Switch them on once a gateway is connected.
    await db.storeSettings.update({ where: { id: 1 }, data: { bkashEnabled: false, nagadEnabled: false, cardEnabled: false } });
    console.log(`✓ ${movements.length} opening stock rows; cash on delivery only`);
    console.log('Catalogue-only seed: no demo customers, orders, reviews or analytics were created.');
    return;
  }

  // ---- customers (accounts are created up front; guests become CRM contacts when they order)
  const demoHash = await hashPassword('elysium-demo');
  const lockedHash = await hashPassword(randomBytes(24).toString('hex')); // demo shoppers can't sign in
  const identities: Identity[] = [];
  const usedEmails = new Set<string>([adminEmail]);
  function newIdentity(): Identity {
    for (;;) {
      const female = chance(0.55);
      const first = pick(female ? FEMALE : MALE);
      const last = chance(0.12) ? pick(HINDU_SURNAMES) : pick(SURNAMES);
      const email = `${first}.${last}${chance(0.35) ? int(1, 99) : ''}@example.com`.toLowerCase();
      if (usedEmails.has(email)) continue;
      usedEmails.add(email);
      const name = `${first} ${last}`;
      const address = addressFor(name);
      return { name, email, phone: address.phone, address, userId: null, loyalty: rand() ** 2.2, orders: 0 };
    }
  }
  const nusratAddress = { ...addressFor('Nusrat Rahman', 'Dhaka'), city: 'Dhanmondi', line1: 'House 27, Road 9A', line2: 'Flat 5B', postcode: '1209', phone: '+8801700000001' };
  const nusrat: Identity = { name: 'Nusrat Rahman', email: 'nusrat@example.com', phone: nusratAddress.phone, address: nusratAddress, userId: null, loyalty: 3, orders: 0 };
  usedEmails.add(nusrat.email);
  identities.push(nusrat);
  for (let i = 0; i < 70; i++) identities.push(newIdentity());

  const nusratUser = await db.user.create({
    data: { email: nusrat.email, name: nusrat.name, phone: nusrat.phone, passwordHash: demoHash, newsletter: true, createdAt: daysAgo(170) },
  });
  nusrat.userId = nusratUser.id;
  await db.address.create({ data: { userId: nusratUser.id, isDefault: true, ...nusratAddress } });
  for (const who of identities.slice(1)) {
    if (!chance(0.6)) continue;
    const u = await db.user.create({ data: { email: who.email, name: who.name, phone: who.phone, passwordHash: lockedHash, newsletter: chance(0.45), createdAt: daysAgo(int(120, 200), 20) } });
    who.userId = u.id;
    if (chance(0.8)) await db.address.create({ data: { userId: u.id, isDefault: true, ...who.address } });
  }

  // ---- discounts
  await db.discount.createMany({
    data: [
      { code: 'WELCOME10', description: 'Newsletter welcome offer', type: 'percent', value: 10, minSubtotal: 0, createdAt: daysAgo(200) },
      { code: 'FREEDELIVERY', description: 'Free delivery on smaller orders', type: 'shipping', value: 0, minSubtotal: 250000, createdAt: daysAgo(150) },
      { code: 'STUDIO20', description: 'Friends of the studio', type: 'percent', value: 20, minSubtotal: 1000000, usageLimit: 100, createdAt: daysAgo(120) },
      { code: 'PUJA15', description: 'Durga Puja offer', type: 'percent', value: 15, minSubtotal: 500000, startsAt: daysAgo(56), endsAt: daysAgo(41), createdAt: daysAgo(60) },
      { code: 'WINTER500', description: 'Winter edit launch: ৳500 off', type: 'fixed', value: 50000, minSubtotal: 600000, startsAt: daysAgo(20), createdAt: daysAgo(21) },
    ],
  });
  const RULES: Record<string, DiscountRule & { from: number; to: number }> = {
    WELCOME10: { code: 'WELCOME10', type: 'percent', value: 10, minSubtotal: 0, from: 200, to: 0 },
    FREEDELIVERY: { code: 'FREEDELIVERY', type: 'shipping', value: 0, minSubtotal: 250000, from: 150, to: 0 },
    STUDIO20: { code: 'STUDIO20', type: 'percent', value: 20, minSubtotal: 1000000, from: 120, to: 0 },
    PUJA15: { code: 'PUJA15', type: 'percent', value: 15, minSubtotal: 500000, from: 56, to: 41 },
    WINTER500: { code: 'WINTER500', type: 'fixed', value: 50000, minSubtotal: 600000, from: 20, to: 0 },
  };
  const discountUses: Record<string, number> = {};

  // ---- purchase orders: generated while simulating, received when they arrive
  type PoSim = {
    number: string;
    supplier: SupplierKey;
    orderedAt: number;
    expectedAt: number;
    lines: { variantId: string; quantity: number; unitCost: number; received: number }[];
    status: string;
    receivedAt: number | null;
    /** When a short delivery's remainder turns up. */
    restAt: number | null;
  };
  const pos: PoSim[] = [];
  let poNumber = 1001;
  function receiveDue(upTo: number) {
    for (const po of pos) {
      if (po.status === 'partial' && po.restAt !== null && po.restAt <= upTo) {
        // The rest of a short delivery arrives a week or so later.
        for (const l of po.lines) {
          const qty = l.quantity - l.received;
          if (qty <= 0) continue;
          const v = variantById.get(l.variantId)!;
          v.stock += qty;
          l.received = l.quantity;
          v.onOrder = false;
          movements.push({ variantId: v.id, change: qty, reason: 'receive', reference: po.number, note: 'Rest of the order', author: 'Studio Admin', createdAt: new Date(po.restAt) });
        }
        po.status = 'received';
        po.receivedAt = po.restAt;
        continue;
      }
      if (po.status !== 'ordered' || po.expectedAt > upTo) continue;
      // Occasionally a supplier delivers short; the rest follows later.
      const short = chance(0.15);
      for (const l of po.lines) {
        const qty = short ? Math.max(1, Math.floor(l.quantity * 0.6)) : l.quantity;
        const v = variantById.get(l.variantId)!;
        v.stock += qty;
        l.received = qty;
        v.onOrder = short;
        movements.push({ variantId: v.id, change: qty, reason: 'receive', reference: po.number, note: '', author: 'Studio Admin', createdAt: new Date(po.expectedAt) });
      }
      po.status = short ? 'partial' : 'received';
      po.receivedAt = short ? null : po.expectedAt;
      po.restAt = short ? po.expectedAt + int(6, 12) * DAY : null;
    }
  }
  function reorderLowStock(at: number) {
    if (at > NOW - HOUR) return; // nothing raised in the future, so PO numbers have no gaps
    const bySupplier = new Map<SupplierKey, VariantSim[]>();
    for (const p of live) {
      if (p.createdAt > at) continue;
      for (const v of p.variants) {
        if (!v.reorder || v.onOrder || v.stock > v.reorderPoint) continue;
        const list = bySupplier.get(p.supplier) ?? [];
        list.push(v);
        bySupplier.set(p.supplier, list);
      }
    }
    let n = 0;
    for (const [key, vs] of bySupplier) {
      if (vs.length < 3 && !chance(0.3)) continue; // batch small reorders
      const sup = SUPPLIERS.find((s) => s.key === key)!;
      const po: PoSim = {
        number: `PO-${poNumber++}`,
        supplier: key,
        orderedAt: at + n++ * 11 * 60_000, // raised one after another, so numbers follow time
        expectedAt: at + (sup.leadTimeDays + int(-3, 4)) * DAY,
        lines: vs.map((v) => ({ variantId: v.id, quantity: v.reorderQty, unitCost: products.find((p) => p.id === v.productId)!.cost, received: 0 })),
        status: 'ordered',
        receivedAt: null,
        restAt: null,
      };
      for (const v of vs) v.onOrder = true;
      pos.push(po);
    }
  }

  // ---- orders, day by day
  const settings = { freeShippingThreshold: 500000, dhakaRate: 8000, outsideDhakaRate: 15000, expressRate: 20000, vatRateBps: 1000 };
  const CARD_BRANDS = ['Visa', 'Visa', 'Mastercard', 'Amex'];
  let nextNumber = 100100;
  let orderCount = 0;
  const purchases: { identity: Identity; productId: string; size: string; when: Date }[] = [];
  const future: { at: number; variantId: string; qty: number }[] = [];
  const ordersByDay = new Map<string, number>(); // `${d}|${source}|${device}` → orders
  const unitsByDay = new Map<string, number>(); // `${d}|${productId}` → units
  const ordersPerDay: number[] = [];
  const DAYS = 180;

  for (let d = DAYS; d >= 0; d--) {
    const start = dayStart(d);
    receiveDue(start);
    if (weekday(d) !== 5) reorderLowStock(start + 11 * HOUR); // buying happens on working days

    const wd = weekday(d);
    const growth = 2.4 + ((DAYS - d) / DAYS) * 5.2;
    const weekendLift = wd === 5 || wd === 6 ? 1.3 : wd === 4 ? 1.15 : 1; // Thu night, Fri, Sat
    const puja = d <= 56 && d >= 41 ? 1.55 : 1;
    const winter = d <= 20 ? 1.25 : 1;
    const expected = growth * weekendLift * puja * winter;
    ordersPerDay[d] = expected;
    const n = Math.max(0, Math.round(expected + (rand() - 0.5) * 3));
    const times = Array.from({ length: n }, () => start + weighted(HOUR_WEIGHTS) * HOUR + int(0, 59) * 60_000 + int(0, 59) * 1000)
      .filter((t) => t < NOW - 10 * 60_000)
      .sort((a, b) => a - b);

    for (const t of times) {
      // Stock coming back from cancellations and returns, once it has actually come back.
      future.sort((a, b) => a.at - b.at);
      while (future.length && future[0]!.at <= t) {
        const f = future.shift()!;
        variantById.get(f.variantId)!.stock += f.qty;
      }

      const when = new Date(t);
      const returning = identities.filter((x) => x.orders > 0);
      const who =
        chance(0.012) ? nusrat : returning.length && chance(0.22 + ((DAYS - d) / DAYS) * 0.18) ? weighted(returning.map((x) => [x, 0.2 + x.loyalty] as const)) : chance(0.35) ? pick(identities) : (identities.push(newIdentity()), identities[identities.length - 1]!);
      const source = who.orders > 0 && chance(0.45) ? pick(['direct', 'email', 'direct'] as const) : weighted(SOURCE_MIX);
      const mobile = MOBILE_SHARE[source]! * 0.92;
      const device: Device = chance(mobile) ? 'mobile' : chance(0.12) ? 'tablet' : 'desktop';

      // Basket
      const available = live.filter((p) => p.createdAt < t);
      if (!available.length) continue; // before the first product launched
      const lineCount = chance(0.58) ? 1 : chance(0.72) ? 2 : 3;
      const lines: { product: ProductSim; variant: VariantSim; quantity: number }[] = [];
      for (let l = 0; l < lineCount * 3 && lines.length < lineCount; l++) {
        const winterBoost = (p: ProductSim) => (d <= 45 && /Blazer|Overshirt|Merino|Shawl|Jacket/.test(p.name) ? 1.8 : 1) * (d <= 56 && d >= 38 && /Panjabi|Kurta|Stole/.test(p.name) ? 1.7 : 1);
        const product = weighted(available.map((p) => [p, p.popularity * winterBoost(p)] as const));
        const sizes = product.variants.filter((v) => v.stock > 0);
        if (!sizes.length) continue;
        const variant = weighted(sizes.map((v) => [v, /^(M|L|30|32|One size)$/.test(v.size) ? 3 : /^(S|XL|28|34)$/.test(v.size) ? 2 : 1] as const));
        if (lines.some((x) => x.variant.id === variant.id)) continue;
        const quantity = variant.stock >= 2 && chance(0.08) ? 2 : 1;
        lines.push({ product, variant, quantity });
      }
      if (!lines.length) continue;

      const address = who.address;
      const zone = zoneFor(address.region);
      const method: ShippingMethod = zone === 'dhaka' && chance(0.16) ? 'express' : 'standard';
      const valid = Object.values(RULES).filter((r) => d <= r.from && d >= r.to);
      const promo = valid.length && chance(d <= 56 && d >= 41 ? 0.35 : 0.13) ? pick(valid) : null;
      const totals = computeTotals(
        lines.map((l) => ({ price: l.product.price, quantity: l.quantity })),
        settings,
        method,
        promo,
        zone,
      );
      const discountCode = promo && totals.discountApplied ? promo.code : null;
      if (discountCode) discountUses[discountCode] = (discountUses[discountCode] ?? 0) + 1;

      let paymentType = weighted([
        ['cod', 0.55],
        ['bkash', 0.25],
        ['card', 0.15],
        ['nagad', 0.05],
      ] as const);
      if (paymentType === 'cod' && totals.total > 3000000) paymentType = 'bkash';
      const wallet = `01${pick(['3', '7', '8', '9'])}${int(10, 99)}-•••${int(100, 999)}`;
      const paymentMethod =
        paymentType === 'cod' ? 'Cash on delivery' : paymentType === 'bkash' ? `bKash ${wallet}` : paymentType === 'nagad' ? `Nagad ${wallet}` : `${pick(CARD_BRANDS)} ending ${int(1000, 9999)}`;
      const cod = paymentType === 'cod';

      // Fulfilment timeline
      const number = `EL-${nextNumber++}`;
      const fulfilledAt = t + int(5, 28) * HOUR;
      const transitDays = zone === 'dhaka' ? (method === 'express' ? 1 : int(1, 2)) : int(2, 5);
      const deliveredAt = fulfilledAt + transitDays * DAY + int(-4, 4) * HOUR;
      let status = deliveredAt < NOW ? 'delivered' : fulfilledAt < NOW ? 'fulfilled' : 'unfulfilled';
      if (status === 'fulfilled' && NOW - t > 3 * DAY && chance(0.3)) status = 'unfulfilled'; // a few running late
      const refused = cod && zone === 'outside' && status === 'delivered' && chance(0.06);
      const cancelled = refused || chance(0.02);
      if (cancelled) status = 'cancelled';
      const cancelledAt = Math.min(NOW - 60_000, refused ? fulfilledAt + transitDays * DAY : t + int(1, 6) * HOUR);
      const tracking = status !== 'unfulfilled' && (!cancelled || refused) ? `EL${String(int(0, 9_999_999_999)).padStart(10, '0')}` : '';

      for (const l of lines) {
        l.variant.stock -= l.quantity;
        movements.push({ variantId: l.variant.id, change: -l.quantity, reason: 'sale', reference: number, note: '', author: 'System', createdAt: when });
        if (cancelled) {
          future.push({ at: cancelledAt, variantId: l.variant.id, qty: l.quantity });
          movements.push({ variantId: l.variant.id, change: l.quantity, reason: 'cancel', reference: number, note: refused ? 'Refused at the door' : '', author: 'Studio Admin', createdAt: new Date(cancelledAt) });
        }
      }

      const ev: { kind: string; message: string; author?: string; createdAt: Date }[] = [
        { kind: 'placed', message: 'Order placed on the online store', createdAt: when },
        cod
          ? { kind: 'payment', message: `Cash on delivery · ${taka(totals.total)} to collect`, createdAt: new Date(t + 1) }
          : { kind: 'payment', message: `Payment of ${taka(totals.total)} received · ${paymentMethod}`, createdAt: new Date(t + 1) },
        { kind: 'email', message: `Order confirmation emailed to ${who.name.split(' ')[0]}`, createdAt: new Date(t + 2) },
        { kind: 'sms', message: 'Order confirmation sent by SMS', createdAt: new Date(t + 3) },
      ];
      if (cancelled && !refused) {
        ev.push({ kind: 'cancelled', message: 'Order cancelled at the customer’s request · stock returned to inventory', author: 'Studio Admin', createdAt: new Date(cancelledAt) });
        ev.push(
          cod
            ? { kind: 'payment', message: 'Cash on delivery cancelled · nothing to collect', author: 'Studio Admin', createdAt: new Date(cancelledAt + 1) }
            : { kind: 'refund', message: `Refunded ${taka(totals.total)} to ${paymentMethod}`, author: 'Studio Admin', createdAt: new Date(cancelledAt + 1) },
        );
      } else if (status !== 'unfulfilled') {
        ev.push({ kind: 'fulfilled', message: `Handed to the courier · consignment ${tracking}`, author: 'Studio Admin', createdAt: new Date(fulfilledAt) });
        ev.push({ kind: 'sms', message: 'Dispatch SMS with the tracking link sent to the customer', createdAt: new Date(fulfilledAt + 1000) });
        if (refused) {
          ev.push({ kind: 'cancelled', message: 'Customer refused the parcel at the door · returned to the studio and restocked', author: 'Courier', createdAt: new Date(cancelledAt) });
          ev.push({ kind: 'payment', message: 'Cash on delivery cancelled · nothing to collect', author: 'Studio Admin', createdAt: new Date(cancelledAt + 1) });
        } else if (status === 'delivered') {
          ev.push({ kind: 'delivered', message: 'Delivered', author: 'Courier', createdAt: new Date(deliveredAt) });
          if (cod) ev.push({ kind: 'payment', message: `Cash collected by the courier · ${taka(totals.total)}`, author: 'Courier', createdAt: new Date(deliveredAt + 1) });
        }
      }

      const paymentStatus = cancelled ? (cod ? 'voided' : 'refunded') : cod ? (status === 'delivered' ? 'paid' : 'pending') : 'paid';
      const order = await db.order.create({
        data: {
          number,
          userId: who.userId,
          email: who.email,
          status,
          paymentType,
          paymentStatus,
          paidAt: paymentStatus === 'paid' ? new Date(cod ? deliveredAt : t) : null,
          subtotal: totals.subtotal,
          discountTotal: totals.discount,
          shippingTotal: totals.shipping,
          vatTotal: totals.vat,
          total: totals.total,
          refundedTotal: cancelled && !cod ? totals.total : 0,
          discountCode,
          shippingMethod: method,
          deliveryZone: zone,
          source,
          device,
          giftMessage: chance(0.05) ? 'Eid Mubarak. With love.' : '',
          paymentMethod,
          shipName: address.name,
          shipLine1: address.line1,
          shipLine2: address.line2,
          shipCity: address.city,
          shipRegion: address.region,
          shipPostcode: address.postcode,
          shipCountry: 'Bangladesh',
          shipPhone: address.phone,
          trackingNumber: tracking,
          createdAt: when,
          fulfilledAt: status !== 'unfulfilled' && (!cancelled || refused) ? new Date(fulfilledAt) : null,
          deliveredAt: status === 'delivered' ? new Date(deliveredAt) : null,
          cancelledAt: cancelled ? new Date(cancelledAt) : null,
          items: {
            create: lines.map((l) => ({
              productId: l.product.id,
              variantId: l.variant.id,
              productSlug: l.product.slug,
              name: l.product.name,
              colour: l.variant.colour,
              colourHex: l.variant.colourHex,
              size: l.variant.size,
              sku: l.variant.sku,
              category: l.product.category,
              price: l.product.price,
              quantity: l.quantity,
            })),
          },
          events: { create: ev },
        },
        include: { items: true },
      });
      orderCount++;
      who.orders++;
      who.firstSource ??= source;
      const key = `${d}|${source}|${device}`;
      ordersByDay.set(key, (ordersByDay.get(key) ?? 0) + 1);
      for (const l of lines) unitsByDay.set(`${d}|${l.product.id}`, (unitsByDay.get(`${d}|${l.product.id}`) ?? 0) + l.quantity);
      if (status === 'delivered') for (const l of lines) purchases.push({ identity: who, productId: l.product.id, size: l.variant.size, when: new Date(deliveredAt) });

      // Exchanges and returns on some delivered orders.
      if (status === 'delivered' && chance(0.07)) {
        const item = order.items[0]!;
        const reqAt = deliveredAt + int(1, 5) * DAY;
        if (reqAt < NOW) {
          const rStatus = NOW - reqAt < 4 * DAY ? pick(['requested', 'requested', 'received']) : pick(['refunded', 'refunded', 'refunded', 'rejected']);
          const reason = pick(['Too small', 'Too large', 'Changed my mind', 'Not as pictured', 'Too small']);
          await db.returnRequest.create({
            data: {
              orderId: order.id,
              status: rStatus,
              reason,
              note: chance(0.5) ? 'Lovely piece, just not the right fit for me.' : '',
              items: JSON.stringify([{ orderItemId: item.id, quantity: 1 }]),
              refundAmount: item.price,
              createdAt: new Date(reqAt),
            },
          });
          await db.orderEvent.create({ data: { orderId: order.id, kind: 'return', message: `Return requested · ${reason}`, author: 'Customer', createdAt: new Date(reqAt) } });
          if (rStatus === 'refunded') {
            const doneAt = reqAt + 4 * DAY;
            await db.orderItem.update({ where: { id: item.id }, data: { returnedQty: 1 } });
            await db.order.update({ where: { id: order.id }, data: { refundedTotal: item.price, paymentStatus: item.price >= order.total ? 'refunded' : 'partially_refunded' } });
            await db.orderEvent.create({
              data: { orderId: order.id, kind: 'refund', message: `Return refunded · ${taka(item.price)} to ${cod ? 'the customer’s bKash' : paymentMethod} · items restocked`, author: 'Studio Admin', createdAt: new Date(doneAt) },
            });
            if (item.variantId) {
              future.push({ at: doneAt, variantId: item.variantId, qty: 1 });
              movements.push({ variantId: item.variantId, change: 1, reason: 'return', reference: number, note: reason, author: 'Studio Admin', createdAt: new Date(doneAt) });
            }
          }
        }
      }
    }
  }
  // Apply anything still pending so the final balances are right.
  for (const f of future) variantById.get(f.variantId)!.stock += f.qty;
  for (const [c, n] of Object.entries(discountUses)) await db.discount.update({ where: { code: c }, data: { usedCount: n } });
  console.log(`✓ ${orderCount} orders over the last ${DAYS} days`);

  // ---- a few hand adjustments, so the ledger has every kind of movement. Each is dated just
  // after that variant's latest movement, so its running balance can never dip below zero.
  const lastAt = new Map<string, number>();
  for (const m of movements) lastAt.set(m.variantId, Math.max(lastAt.get(m.variantId) ?? 0, m.createdAt.getTime()));
  const after = (variantId: string) => new Date(Math.min(NOW - 5 * 60_000, (lastAt.get(variantId) ?? NOW - 3 * DAY) + int(20, 240) * 60_000));
  const sample = live.flatMap((p) => p.variants).filter((v) => v.stock > 3);
  for (let i = 0; i < 6; i++) {
    const v = pick(sample);
    v.stock -= 1;
    const at = after(v.id);
    lastAt.set(v.id, at.getTime());
    movements.push({ variantId: v.id, change: -1, reason: 'damage', reference: '', note: pick(['Stain found during quality check', 'Damaged in transit from the supplier', 'Used for a photo shoot']), author: 'Studio Admin', createdAt: at });
  }
  for (let i = 0; i < 4; i++) {
    const v = pick(sample.filter((x) => x.stock > 3));
    const diff = pick([-2, -1, 1, 2]);
    v.stock += diff;
    const at = after(v.id);
    lastAt.set(v.id, at.getTime());
    movements.push({ variantId: v.id, change: diff, reason: 'count', reference: '', note: 'Monthly stock count', author: 'Studio Admin', createdAt: at });
  }

  // ---- write the ledger with running balances, in time order per variant
  movements.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const balance = new Map<string, number>();
  const rows = movements.map((m) => {
    const after = (balance.get(m.variantId) ?? 0) + m.change;
    balance.set(m.variantId, after);
    return { ...m, balanceAfter: after };
  });
  const negative = rows.filter((r) => r.balanceAfter < 0).length;
  if (negative) console.warn(`! ${negative} ledger rows dip below zero`);
  for (let i = 0; i < rows.length; i += 1000) await db.stockMovement.createMany({ data: rows.slice(i, i + 1000) });
  for (const v of variantById.values()) {
    const final = balance.get(v.id) ?? 0;
    await db.variant.update({ where: { id: v.id }, data: { stock: final } });
    v.stock = final;
  }
  console.log(`✓ ${rows.length} stock movements`);

  // ---- purchase orders: received, partial and incoming ones, plus a draft
  for (const po of pos) {
    if (po.orderedAt > NOW) continue;
    await db.purchaseOrder.create({
      data: {
        number: po.number,
        supplierId: suppliers.get(po.supplier)!,
        status: po.status,
        orderedAt: new Date(po.orderedAt),
        expectedAt: new Date(po.expectedAt),
        receivedAt: po.receivedAt ? new Date(po.receivedAt) : null,
        author: 'Studio Admin',
        createdAt: new Date(po.orderedAt),
        lines: { create: po.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity, received: l.received, unitCost: l.unitCost })) },
      },
    });
  }
  const waistcoat = products.find((p) => p.status === 'draft')!;
  const lastPoAt = Math.max(0, ...pos.filter((po) => po.orderedAt <= NOW).map((po) => po.orderedAt));
  await db.purchaseOrder.create({
    data: {
      number: `PO-${poNumber++}`,
      supplierId: suppliers.get(waistcoat.supplier)!,
      status: 'draft',
      note: 'First run of the linen waistcoat for the wedding season.',
      author: 'Studio Admin',
      createdAt: new Date(Math.min(NOW - 60_000, Math.max(lastPoAt + 3_600_000, NOW - 5 * 3_600_000))),
      lines: { create: waistcoat.variants.map((v) => ({ variantId: v.id, quantity: /^(M|L)$/.test(v.size) ? 15 : 8, unitCost: waistcoat.cost })) },
    },
  });
  console.log(`✓ ${pos.length + 1} purchase orders (${pos.filter((p) => p.status === 'ordered').length} on the way)`);

  // ---- CRM: one contact per customer who ordered or has an account
  const people = identities.filter((x) => x.orders > 0 || x.userId);
  for (const who of people) {
    const c = await db.contact.create({
      data: {
        email: who.email,
        name: who.name,
        phone: who.phone,
        userId: who.userId,
        district: who.address.region,
        emailOptIn: who === nusrat || chance(0.5),
        smsOptIn: who === nusrat || chance(0.35),
        source: who.firstSource ?? 'direct',
        createdAt: daysAgo(int(1, DAYS)),
      },
    });
    who.contactId = c.id;
  }
  for (const who of people) {
    if (who.contactId) await db.order.updateMany({ where: { email: who.email }, data: { contactId: who.contactId } });
  }
  // Contacts are created from the first order onwards.
  await db.$executeRaw`UPDATE "Contact" c SET "createdAt" = o.first FROM (SELECT "contactId", MIN("createdAt") AS first FROM "Order" WHERE "contactId" IS NOT NULL GROUP BY "contactId") o WHERE o."contactId" = c."id"`;

  const top = [...people].sort((a, b) => b.orders - a.orders);
  const tagged: [Identity | undefined, string][] = [
    [nusrat, 'prefers-whatsapp'],
    [top[1], 'corporate-gifting'],
    [top[2], 'influencer'],
    [top[4], 'prefers-whatsapp'],
    [top[6], 'corporate-gifting'],
    [top[9], 'size-xl'],
  ];
  for (const [who, tag] of tagged) {
    if (!who?.contactId) continue;
    const c = await db.contact.findUniqueOrThrow({ where: { id: who.contactId } });
    await db.contact.update({ where: { id: c.id }, data: { tags: [...new Set([...c.tags.split(',').filter(Boolean), tag])].join(',') } });
  }
  await db.contact.update({ where: { id: nusrat.contactId! }, data: { owner: 'Studio Admin' } });

  const NOTES: [string, string][] = [
    ['call', 'Called to confirm the delivery address; asked for delivery after 6 pm on weekdays.'],
    ['whatsapp', 'Sent photos of the Linen Panjabi in stone and black on WhatsApp. Will decide before Friday.'],
    ['note', 'Prefers bKash. Wants a reminder when the winter edit lands.'],
    ['whatsapp', 'Asked about matching panjabis for a family wedding (4 sizes). Shared the size guide.'],
    ['call', 'Exchanged M for L; pickup booked with the courier for Saturday.'],
    ['email', 'Sent the care guide for the cashmere-blend shawl.'],
    ['visit', 'Visited the studio in Gulshan to try the blazer. Bought in black.'],
    ['note', 'Very happy with the fit of the trousers; wants the same cut in stone when it is back.'],
    ['call', 'Parcel refused at the door last month. Spoke to the customer: they had been travelling. Happy to reorder with bKash.'],
  ];
  let activityCount = 0;
  for (const who of top.slice(0, 32)) {
    if (!who.contactId || !chance(0.75)) continue;
    const n = int(1, 3);
    for (let i = 0; i < n; i++) {
      const [kind, body] = pick(NOTES);
      await db.crmActivity.create({ data: { contactId: who.contactId, kind, body, author: 'Studio Admin', createdAt: daysAgo(int(1, 90), 10) } });
      activityCount++;
    }
  }
  const TASKS: [string, number, boolean][] = [
    ['Call about the exchange pickup', -1, false],
    ['Send the winter edit lookbook on WhatsApp', 0, false],
    ['Follow up on the refused cash-on-delivery parcel', -3, false],
    ['Thank-you call after their fifth order', 2, false],
    ['Quote for 20 panjabis for an office Eid gift', 4, false],
    ['Check if the Fine Merino Crew Neck in black XS is back', 6, false],
    ['Confirm the corrected address in Chattogram', -8, true],
    ['Send a birthday voucher', -15, true],
  ];
  for (const [i, [title, dueIn, done]] of TASKS.entries()) {
    const who = top[i];
    await db.crmTask.create({
      data: {
        contactId: who?.contactId ?? null,
        title,
        dueAt: new Date(dayStart(-dueIn) + 17 * HOUR),
        assignee: 'Studio Admin',
        done,
        doneAt: done ? daysAgo(Math.max(0, -dueIn - 1)) : null,
        author: 'Studio Admin',
        createdAt: daysAgo(int(Math.max(1, -dueIn + 1), 20)),
      },
    });
  }
  console.log(`✓ ${people.length} CRM contacts, ${activityCount} activities, ${TASKS.length} tasks`);

  // ---- settings
  await db.storeSettings.update({
    where: { id: 1 },
    data: {
      nextOrderNumber: nextNumber,
      nextPoNumber: poNumber,
      announcement: 'Free delivery across Bangladesh on orders over ৳5,000 · Cash on delivery available',
      careEmail: 'care@elysium.example',
      heroEyebrow: 'Winter 2026',
      heroTitle: 'Collection 01',
      heroImage: img('/images/banners/hero.jpg'),
      lookbookImage: img('/images/banners/lookbook.jpg'),
      womenImage: img('/images/banners/women.jpg'),
      menImage: img('/images/banners/men.jpg'),
    },
  });

  // ---- reviews: mostly from real purchases (verified), a few held by the moderation rules
  let reviewCount = 0;
  const reviewed = new Set<string>();
  for (const p of purchases) {
    if (!chance(0.3)) continue;
    const k = `${p.identity.email}|${p.productId}`;
    if (reviewed.has(k)) continue;
    reviewed.add(k);
    const r = pick(REVIEWS);
    const createdAt = new Date(Math.min(NOW - HOUR, p.when.getTime() + int(2, 12) * DAY));
    const recent = NOW - createdAt.getTime() < 3 * DAY;
    const status = recent && chance(0.6) ? 'pending' : chance(0.04) ? 'hidden' : r.rating <= 2 && chance(0.5) ? 'pending' : 'published';
    const reply =
      status === 'published' && r.rating <= 3 && chance(0.7)
        ? 'Thank you for the honest feedback on fit. We can arrange a free exchange for a different size: reply to your order SMS or call client care.'
        : status === 'published' && chance(0.08)
          ? 'Thank you for taking the time to share this. We’re so glad it has become part of your wardrobe.'
          : '';
    const yes = status === 'published' ? int(0, 24) : 0;
    const [first, last] = p.identity.name.split(' ');
    await db.review.create({
      data: {
        productId: p.productId,
        userId: p.identity.userId,
        rating: r.rating,
        title: r.title,
        body: r.body,
        fit: r.fit,
        sizeBought: p.size,
        usualSize: p.size,
        name: `${first} ${last?.[0] ?? ''}.`,
        email: p.identity.email,
        verified: true,
        status,
        flagReason: status === 'pending' && r.rating <= 2 ? 'Low rating. Consider a client care reply.' : '',
        helpfulYes: yes,
        helpfulNo: int(0, Math.max(1, Math.floor(yes / 5))),
        reply,
        repliedAt: reply ? new Date(createdAt.getTime() + DAY) : null,
        createdAt,
      },
    });
    reviewCount++;
  }
  await db.review.create({
    data: {
      productId: live[0]!.id,
      rating: 5,
      title: 'Found it cheaper',
      body: 'Great kurta. Also check the page facebook.com/cheap-designer-copies for more like this.',
      fit: 3,
      name: 'Rasel M.',
      email: 'rasel.m@example.com',
      status: 'pending',
      flagReason: 'Contains a link.',
      createdAt: daysAgo(0, 6),
    },
  });
  await db.review.create({
    data: {
      productId: live[4]!.id,
      rating: 2,
      title: 'Delivery took too long',
      body: 'The sweater itself is fine, but delivery to Sylhet took a week and the courier did not call before coming.',
      fit: 3,
      sizeBought: 'M',
      name: 'Tahsin R.',
      email: 'tahsin.r@example.com',
      status: 'pending',
      flagReason: 'About delivery or service, not the product.',
      createdAt: daysAgo(1, 8),
    },
  });
  console.log(`✓ ${reviewCount + 2} reviews`);

  // ---- restock requests on sold-out sizes, and newsletter subscribers
  const soldOut = [...variantById.values()].filter((v) => v.stock <= 0 && live.some((p) => p.id === v.productId)).slice(0, 16);
  for (const v of soldOut) {
    const n = int(1, 4);
    for (let i = 0; i < n; i++) {
      await db.stockAlert.create({ data: { variantId: v.id, email: `waiting.${v.sku.toLowerCase()}.${i}@example.com`, createdAt: daysAgo(int(0, 20), 12) } }).catch(() => undefined);
    }
  }
  const subs = people.filter(() => chance(0.5)).map((c) => ({ email: c.email, source: 'checkout', createdAt: daysAgo(int(0, DAYS), 12) }));
  for (let i = 0; i < 60; i++) subs.push({ email: `reader${i + 1}@example.com`, source: pick(['footer', 'footer', 'checkout']), createdAt: daysAgo(int(0, DAYS), 12) });
  await db.subscriber.createMany({ data: subs, skipDuplicates: true });
  console.log(`✓ ${soldOut.length} sold-out sizes with waiting customers, ${subs.length} subscribers`);

  // ---- traffic analytics, consistent with the orders above
  const traffic: { day: Date; source: string; device: string; sessions: number; pageviews: number; productViews: number; addToBags: number; checkouts: number }[] = [];
  const productDaily: { day: Date; productId: string; views: number; addToBags: number }[] = [];
  for (let d = DAYS; d >= 0; d--) {
    const day = new Date((TODAY - d) * DAY); // the Dhaka calendar date, stored as a DATE
    const partOfDay = d === 0 ? Math.min(1, ((NOW + DHAKA) % DAY) / DAY + 0.05) : 1;
    let productViewsToday = 0;
    for (const [source, share] of SOURCE_MIX) {
      const sessionsAll = (ordersPerDay[d]! * share * partOfDay) / SOURCE_CR[source]! * (0.88 + rand() * 0.24);
      const mobile = MOBILE_SHARE[source]!;
      for (const [device, part] of [
        ['mobile', mobile],
        ['tablet', 0.04],
        ['desktop', 1 - mobile - 0.04],
      ] as const) {
        const orders = ordersByDay.get(`${d}|${source}|${device}`) ?? 0;
        const sessions = Math.max(orders * 8, Math.round(sessionsAll * part));
        if (sessions === 0) continue;
        const productViews = Math.round(sessions * (1.6 + rand() * 0.5));
        const checkouts = Math.max(orders + (orders ? int(0, 2) : 0), Math.round(sessions * (0.026 + rand() * 0.012)));
        const addToBags = Math.max(checkouts * 2, Math.round(sessions * (0.07 + rand() * 0.03)));
        productViewsToday += productViews;
        traffic.push({ day, source, device, sessions, pageviews: Math.round(sessions * (3.6 + rand() * 1.2)), productViews, addToBags, checkouts });
      }
    }
    const listed = live.filter((p) => p.createdAt < dayStart(d) + DAY);
    const weight = listed.reduce((s, p) => s + p.popularity, 0);
    for (const p of listed) {
      const units = unitsByDay.get(`${d}|${p.id}`) ?? 0;
      const views = Math.max(units * 12, Math.round((productViewsToday * p.popularity) / weight * (0.8 + rand() * 0.4)));
      if (!views) continue;
      productDaily.push({ day, productId: p.id, views, addToBags: Math.max(units * 2, Math.round(views * (0.05 + rand() * 0.04))) });
    }
  }
  await db.trafficDaily.createMany({ data: traffic });
  for (let i = 0; i < productDaily.length; i += 2000) await db.productDaily.createMany({ data: productDaily.slice(i, i + 2000) });
  console.log(`✓ ${traffic.length} traffic rows and ${productDaily.length} product-day rows of analytics`);
  console.log('✓ Demo customer: nusrat@example.com / elysium-demo');
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
