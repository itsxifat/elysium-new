# Elysium

Storefront and admin panel for Elysium, a premium clothing brand based in Bangladesh. Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Prisma and PostgreSQL.

Prices are in Bangladeshi taka (৳) and include VAT. Checkout takes cash on delivery, bKash, Nagad and cards. Delivery is charged by zone (inside or outside Dhaka) to any of the 64 districts, and reports run on Dhaka time.

## Run it locally

You need Node.js 20+ and Docker.

```bash
npm install
cp .env.example .env        # then set ADMIN_EMAIL and ADMIN_PASSWORD
npm run db:up               # starts PostgreSQL on localhost:5433
npm run setup               # creates the tables and seeds a demo store
npm run dev                 # http://localhost:3000
```

The seed creates:

- the admin account from `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` (sign in at `/account/login`, you land on `/admin`)
- a demo customer, `nusrat@example.com` / `elysium-demo`
- 20 products with photos, 4 collections with banners, about 500 customer contacts and 1,100 orders over the last 180 days
- returns, reviews, discount codes and restock requests
- suppliers, purchase orders and a full stock ledger
- CRM activity and follow-ups, and six months of traffic analytics

To rebuild the demo store from scratch: `npm run db:reset` (this deletes all data in the local database).

Payments run in **test mode**:

- **Cash on delivery** places the order straight away. The admin collects it on delivery.
- **bKash and Nagad** accept any valid Bangladeshi mobile number. Only a masked number is stored.
- **Cards**: use `4242 4242 4242 4242` with any future expiry and CVC. `4000 0000 0000 0002` simulates a decline. Card numbers are checked and discarded; only the brand and last four digits are stored.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build && npm start` | Production build and server |
| `npm run typecheck` | TypeScript check (run `npx next typegen` first on a fresh clone) |
| `npm run db:push` | Apply `prisma/schema.prisma` to the database |
| `npm run db:seed` | Seed the demo store (skips the catalogue if one already exists) |

## What's in it

**Storefront**: home page with a hero slideshow, driven from admin settings; shop by department, category and type (`/shop/women/outerwear/coats`) with filters for colour, size, price and stock; collections; search with suggestions; product pages with gallery, live stock, size guide, fit summary, delivery estimate, restock alerts and "complete the look"; reviews with photos, fit, topic filters and helpful votes; bag with save-for-later and promo codes; one-page checkout; order confirmation and tracking; wishlist; recently viewed.

**Accounts**: sign in and register, order history, order tracking, self-service returns within the return window, saved addresses, profile and password, written reviews.

**Admin** (`/admin`):

- **Dashboard**: revenue chart, KPIs against the previous period, sales by category, top products, low stock, and what needs attention.
- **Analytics**:
  - Net revenue, orders, conversion rate, average order value, sessions and new customers, each against the previous period.
  - A conversion funnel, traffic sources, devices, sales by division and district, and payment methods with cash-on-delivery refusals.
  - An orders-by-hour heatmap, new versus returning customers, gross margin after VAT, product performance, retention by first-order month and return reasons.
  - Traffic is counted without cookies or personal data (see below).
- **Orders**:
  - Bulk fulfilment, refunds, cancellation with restock, and courier consignment IDs.
  - A "cash to collect" view for cash-on-delivery orders.
  - An internal timeline with notes, return handling and CSV export.
- **Contacts (CRM)**: every customer, account and subscriber in one list.
  - RFM segments (champions, loyal, promising, new, at risk, one-time, lapsed, leads), each with a suggested next step.
  - Tags and an owner per contact, and a logged history of calls, WhatsApp, SMS, email, visits and notes.
  - Marketing consent for email and SMS, with every change recorded.
  - Call and WhatsApp links, and CSV export of opted-in contacts only.
- **Follow-ups**: tasks per contact or general, grouped into overdue, today and upcoming.
- **Inventory**:
  - Every stock change goes through one ledger with a reason (sale, return, receipt, count, damage, adjustment).
  - Stock cover in days from the last 30 days of sales, and reorder points and quantities per variant.
  - Reorder suggestions that account for supplier lead time and stock already on order. Restocking a sold-out size marks waiting customers as notified.
- **Purchase orders and suppliers**:
  - Draft purchase orders from the reorder suggestions, mark them ordered, and receive full or part deliveries into stock.
  - Supplier lead times, on-time rate and 12 months of received value.
- **Products**: an editor for media upload, variants, pricing with margin, supplier, collections and a search-result preview.
- **Reviews**: a moderation queue, bulk actions, reply templates and auto-moderation rules.
- **Also**: discount codes, hero slides (add, reorder, hide, mark dark images so the header turns white), store settings (delivery rates, VAT rate, payment methods, cash-on-delivery limit) and global search.

**Analytics without cookies.**
- The store sends a small beacon (`/api/t`) for page views, product views, adds to bag and checkout starts.
- It sets no cookies and stores no IP addresses or personal data. A session lasts until the browser tab closes.
- Counts are buffered in memory and written to daily totals, so heavy traffic doesn't mean heavy database writes.
- Bots and cross-site requests are ignored.
- Ad blockers can hide some visits, so conversion rates may read slightly high.

## Built for heavy traffic

- **Pages are cached, not rendered per visitor.**
  - The home, shop, collection and product pages are statically generated and refreshed in the background (ISR, every 10 minutes at most).
  - Admin edits refresh the affected pages immediately through cache tags.
  - A CDN can serve almost all browsing traffic without touching the database.
- **Per-visitor data loads separately.** The bag count, sign-in state and wishlist come from a small uncached `/api/session` call. Live stock for the selected size comes from `/api/products/[id]/stock`, which is CDN-cacheable for 15 seconds.
- **Filtering and sorting happen in the browser** over the cached catalogue, so they cost the server nothing. Search runs against an in-memory copy of the catalogue.
- **No overselling.**
  - Checkout reserves stock with conditional updates inside one transaction, so two shoppers can't buy the last item.
  - Discount usage limits are enforced the same way.
- **Database indexes** cover every list and lookup the app makes.
- Use a pooled connection (PgBouncer, Neon, Supabase pooler) for `DATABASE_URL` and a direct one for `DIRECT_URL`.

## SEO

- Server-rendered HTML for every public page, including product grids (filters enhance it in the browser).
- Unique titles and descriptions, canonical URLs (filtered views point at the clean category URL), Open Graph and Twitter cards.
- Structured data:
  - `Organization` and `WebSite` with a search action
  - `Product` with offers, return policy, ratings and reviews
  - `BreadcrumbList`, `CollectionPage` / `ItemList` and `FAQPage`
- `sitemap.xml` (only pages with products), `robots.txt` (keeps account, checkout, bag and filtered URLs out of the index), web manifest and icons.
- Per-product SEO title and description fields in the admin, with a live search-result preview.

## Security

- **Passwords and sessions**:
  - Passwords are hashed with scrypt.
  - Session tokens are random and stored only as SHA-256 hashes, in httpOnly, SameSite=Lax cookies (Secure in production).
  - Changing a password signs out every other session.
- **Sign-in**: rate limits by IP and by email, constant-time responses for unknown emails, and no open redirects after sign-in.
- **Abuse protection**: rate limits are stored in PostgreSQL, so they hold across server instances. They cover sign-in, registration, checkout, reviews, uploads, newsletter and restock forms. Public forms also have honeypot fields.
- **Validation**: every input is validated on the server with zod. Prices and totals are always recalculated on the server; nothing from the browser is trusted.
- **Admin**: every admin page and action checks the admin role on the server. Admin pages are not indexed.
- **Orders and reviews**:
  - Guests can only see orders placed in their own browser, through an httpOnly cookie with opaque ids.
  - Accounts never claim guest orders by email alone.
- **Uploads**:
  - The file type is detected from the file's bytes, never its name.
  - Files are stored under random names and served with `nosniff` and a sandboxed CSP.
- **Headers**: Content-Security-Policy, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy and COOP.
- **CSV export**: guards against spreadsheet formula injection.

**What the app can't do on its own.** No website is immune to every attack. Volumetric DDoS and bot floods have to be absorbed before they reach your server. Put the site behind a CDN with a web application firewall: Cloudflare, Vercel's firewall, AWS CloudFront + WAF, or Fastly. Turn on its DDoS protection, bot management and rate limiting. Keep dependencies updated (`npm audit`), use strong unique admin passwords, restrict database access to the app's network, and take regular database backups.

## Deploying

The live store at https://elysium-lifestyle.bd runs on a Linux server, behind nginx with a Let's Encrypt certificate. The `deploy/` folder holds everything for it.

| What | Where on the server |
| --- | --- |
| App | systemd `elysium-store.service`, Next.js standalone server on 127.0.0.1:3700, private Node in `/opt/elysium-store/node` |
| Releases | `/opt/elysium-store/releases/*`; `/opt/elysium-store/current` is the live one, and the five newest are kept |
| Settings | `/etc/elysium-store/elysium-store.env` (database URL; readable only by root and the app) |
| Uploads | `/var/lib/elysium-store/storage/uploads`, kept across releases |
| Database | its own role and database, `elysium_store`, in the server's PostgreSQL |
| nginx | `/etc/nginx/sites-available/elysium-lifestyle.bd`, which certbot edits; change it by hand, back it up first and run `nginx -t` before reloading |

**To release a new version**, start Docker Desktop and run `bash deploy/deploy.sh` from the project root in Git Bash. It needs `deploy/.deploy.env` (not in git) with `DEPLOY_HOST` and `DEPLOY_KEY`. The script:

1. opens an SSH tunnel to the server's database
2. applies `prisma/schema.prisma`, stopping on any change that would lose data
3. builds in a Linux container, because the shop pages are prerendered from the live data
4. uploads the build and switches to it, rolling back automatically if the new release fails its health check

The build runs on your PC, not on the server, which is shared with other apps and short on memory. The app is capped at 900 MB.

**First-time setup** (already done): `deploy/server/setup.sh` creates the user, folders, Node runtime, database and service. `deploy/server/site.sh` adds the nginx site and certificate. The first deploy ran with `SEED=1`, which seeds with `SEED_MODE=catalogue`: products, collections, suppliers, opening stock and the admin account, but none of the demo customers, orders, reviews or traffic. Only cash on delivery is switched on, because bKash, Nagad and cards stay in test mode until a payment gateway is connected.

### Deploying somewhere else

1. Create a production PostgreSQL database and set `DATABASE_URL` (pooled) and `DIRECT_URL` (direct).
2. Set `NEXT_PUBLIC_SITE_URL` to your real domain (used for canonical URLs, the sitemap and social previews).
3. Set a strong `ADMIN_PASSWORD`, run `npm run db:push`, then `npm run db:seed` once to create the admin. Delete or replace the demo catalogue before launch.
4. Deploy to Vercel or any Node host (`npm run build && npm start`), behind a CDN/WAF as described above.
5. For more than one server, move uploads from local disk (`storage/uploads`) to an object store such as S3 or R2. Only the two functions in `src/lib/storage.ts` need to change.

## Before taking real payments

The checkout is a complete, tested flow in test mode. To go live:

1. **Online payments.** Connect a Bangladeshi payment gateway: SSLCommerz (cards, bKash, Nagad and bank wallets on one hosted page), or bKash and Nagad's own merchant checkouts. Redirect to the gateway in `src/actions/checkout.ts` and mark the order paid from the gateway's verified callback, never from the browser. Wallet PINs and card numbers should only ever touch the gateway.
2. **Courier.** Consignment IDs are typed in by hand today. Connect your courier's API (for example Pathao, Steadfast or RedX) to book pickups and pull tracking status.
3. **Messages.** Add order confirmation, shipping and restock messages by email (Postmark, Resend or SendGrid) and SMS through a Bangladeshi SMS gateway. The order timeline already records when each one should go out.
4. **VAT.** Prices include VAT at the rate set in the admin (10% in the demo). Confirm the rate and how it is shown on receipts with your accountant.

## Photos and banners

The product photos and banners in `public/images` were generated with the image tool in OpenAI Codex, from the prompts in `tools/imagegen/codex_generate.py`. They are realistic demo images, not photos of the actual garments. Replace them with photography of the real collection before launch: upload in the product editor, or drop files with the same names into `public/images` and run `npm run db:reset`.

Each product is generated as a chain. The first photo is made fresh, and the close-up and other colours are made from it as a reference, so a product keeps one model, cut and backdrop across its photos. To generate them again, you need the `codex` CLI signed in with a ChatGPT account (set `CODEX_BIN` if it isn't on PATH) and Pillow:

```bash
cd tools/imagegen
python codex_generate.py                       # every image that doesn't exist yet
python codex_generate.py --only banner-hero    # redo specific images
python codex_generate.py --list                # show the jobs and prompts
```

Image generation counts against the ChatGPT plan's Codex usage limits. If a limit is reached, the run stops and lists what's left; run it again later to continue.

`tools/imagegen/generate.py` is an offline alternative that runs SDXL-Lightning on a CPU, with no account or usage limits. It is slower (about two minutes per image) and less faithful; for example, black garments often come out grey. Setup is at the top of that file and in `requirements.txt`; its prompts come from `make_jobs.py`.

## Project layout

```
prisma/            schema.prisma, seed.ts
src/actions/       server actions (cart, checkout, account, reviews, admin)
src/app/(store)/   storefront pages
src/app/(checkout) checkout and order confirmation
src/app/admin/     admin panel
src/app/api/       session, search, stock, upload and analytics beacon endpoints
src/components/    UI: store/, admin/, shared ui.tsx and icons.tsx
src/lib/           data access, pricing, auth, security, validation, analytics, CRM, reorder planning
tools/imagegen/    generators for the demo photos and banners (Codex, or SDXL offline)
```
