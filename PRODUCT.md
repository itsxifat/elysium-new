# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Elysium sells to four groups of shoppers, all confirmed as primary:

- Urban professionals, 25–40, in Dhaka and Chattogram, buying quality everyday wear for themselves.
- Occasion and gift buyers shopping for Eid, weddings, Pohela Boishakh and family gifts.
- Young, fashion-forward shoppers, 18–28, students and young earners who follow Instagram and shop mostly on mobile.
- Expat and diaspora buyers: Bangladeshis abroad or expats in Dhaka who want modern Bangladeshi design.

A second audience is the Elysium team. They use the admin panel daily to fulfil orders and collect cash on delivery, and to run customer follow-ups (CRM), stock, purchase orders and suppliers. They also read the sales analytics.

## Product Purpose

Elysium is an online store for a premium clothing brand based in Bangladesh, with an admin panel that runs the business behind it. Shoppers browse, choose a size and colour, and pay by cash on delivery, bKash, Nagad or card. Orders are delivered inside and outside Dhaka. Success means shoppers trust a premium brand enough to order online, come back, and recommend it. The team should be able to run sales, customers and stock from one place.

## Positioning

Two things set Elysium apart, both confirmed by the owner:

- **Minimal, timeless design.** Clean cuts and a considered palette that don't date; the range goes beyond black and white.
- **Premium service.** Easy exchanges, careful packaging and personal help over WhatsApp.

## Operating Context

- Prices are in Bangladeshi taka (৳) and include VAT. Delivery is charged by zone (inside or outside Dhaka) to all 64 districts. Cash on delivery is the most common way to pay.
- Mobile is the main shopping device for younger buyers. Diaspora buyers browse from abroad.
- Peak shopping comes around Eid, weddings and Pohela Boishakh.
- The team works the admin on desktop through the day: cash-to-collect lists, WhatsApp and phone follow-ups with customers, receiving stock from local workshops and mills.

## Capabilities and Constraints

- **Storefront:**
  - Shop by department, category and collection; search.
  - Product pages with size guide, live stock and restock alerts.
  - Reviews, bag, one-page checkout, accounts, order tracking, returns and wishlist.
- **Admin:**
  - Dashboard and analytics: funnel, sources, geography, cohorts.
  - Orders, including cash to collect.
  - Contacts CRM with segments, activity and follow-ups.
  - Inventory with stock ledger and reorder planning; purchase orders and suppliers.
  - Products, reviews, discounts and settings.
- Built with Next.js 16 and Tailwind CSS 4 on PostgreSQL. It must handle heavy daily traffic, stay SEO-friendly and stay secure.
- Payments run in test mode. SSLCommerz or bKash/Nagad integration is still to come.

## Brand Commitments

- The name **Elysium** and its existing logo files (`public/` icons) stay.
- **Keep the current design.** The owner reviewed new directions and declined them: the monochrome palette, type, layout and photography stay as they are.
- **Rounded corners everywhere.** Square edges were the problem ("choking"), so actions are pills, fields and tiles are softly rounded, and cards, panels, photos and dialogs have large radii.
- **Few borders.** Cards and panels sit on the page through tone (bone panels) and soft shadow, not outlines. Keep only light hairline dividers inside lists and tables, and avoid heavy black rules.
- Visible scrollbars are not wanted anywhere.

## Evidence on Hand

- Product photos and banners in `public/images/` were generated with OpenAI Codex's image tool. They are demo images, to be replaced with real photography before launch.
- No real customer testimonials, press or sales figures exist. Seeded orders, reviews and analytics are synthetic demo data and must not be presented as real claims.

## Product Principles

1. **Trust first.** A shopper paying cash on delivery or sending money by bKash must feel they are dealing with a real, careful brand.
2. **Timeless over trendy.** The clothes are minimal and lasting. The interface should feel considered, not seasonal.
3. **Service is visible.** Exchanges, delivery promises and WhatsApp help show up where decisions are made.
4. **Mobile first for shoppers, desk first for the team.**

## Accessibility & Inclusion

Shoppers range from students to older family gift buyers, on budget Android phones as well as desktops. Keep text readable, tap targets generous and pages light on slow mobile networks. Aim for WCAG 2.2 AA.
