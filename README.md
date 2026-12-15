# SPICE KITCHEN — Tea Shop Website, Counter Tablet, Billing POS & Admin

A complete, Vercel-ready Next.js application for **SPICE KITCHEN** with four connected modules:

1. **Brand Website (`/`)** — Live-synced public website showcasing SPICE KITCHEN's menu (108 items across 16 sections), dietary badges, and store hours.
2. **Customer Counter Tablet (`/kiosk`)** — Self-ordering kiosk designed for a tablet on the counter. Customers select items, add customization notes (`No Sugar`, `Low Sugar`, `With Ice`, `Low Ice`, `No Ice`, `Less Spicy`, custom notes), receive an Order ID (`SK-101`) with Date/Time, and get a **visual popup + voice announcement** (`speechSynthesis` + chime) when the kitchen marks their order Ready.
3. **Team Billing & Kitchen POS (`/pos`)** — Live kitchen order queue showing Order ID, Date, Items, Qty, and highlighted customization notes. Includes **Notify Ready (Voice)**, **Re-announce Voice**, Quick Walk-in Billing, Cash/UPI/Card payment collection, and **58mm/80mm Thermal Receipt Printing**.
4. **Master Admin Panel (`/admin`)** — Controls the Website, Billing POS, and Counter Tablet from one place:
   - Sales KPIs & top-selling items
   - Menu Manager (including the 8 photo-extracted items flagged for owner verification)
   - Order/Bill ledger with CSV export for Excel
   - Shop, GST, UPI, Voice script, and Staff PIN settings (default PIN: `1234`)

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Without `DATABASE_URL`, the app automatically stores data in `.data/spice-kitchen.json` so you can test all 4 panels locally right away.

## Deploying via GitHub to Vercel

1. Push this repository to GitHub.
2. Import the repository in **Vercel** and deploy (zero build configuration needed).
3. In your Vercel project, go to **Storage → Marketplace → Neon** (Serverless Postgres) and connect a Neon database to the project (`DATABASE_URL` is auto-injected).
4. Redeploy once — `SPICE KITCHEN` automatically initializes its Postgres tables and seeds all 108 menu items on first request so your Counter Tablet, Kitchen PC, Website, and Admin stay synced across all devices.
