# Astro Shopify Storefront

A minimal headless Shopify storefront using Astro, TypeScript, and Shopify's
Storefront API.

## Setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env` and add your Shopify values:

   ```dotenv
   SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
   SHOPIFY_STOREFRONT_ACCESS_TOKEN=your-storefront-access-token
   SHOPIFY_API_VERSION=2026-04
   ```

   Create the Storefront access token in Shopify and grant the Storefront API
   permissions required to read products and collections and manage carts.
   Keep the token server-side and never prefix it with `PUBLIC_`.

3. Start the development server:

   ```sh
   npm run dev
   ```

4. Open `http://localhost:4321`.

## Commands

- `npm run dev` starts the local development server.
- `npm run check` runs Astro and TypeScript diagnostics.
- `npm run build` creates the production server build.
- `npm run preview` runs the built site locally.

## Structure

- `src/lib/shopify.ts`: Storefront API client, types, queries, and cart mutations.
- `src/pages/products/`: Product listing and dynamic product route.
- `src/pages/collections/`: Collection listing route.
- `src/pages/cart.astro`: Cookie-backed cart view.
- `src/pages/api/cart/add.ts`: Server endpoint for adding a variant to a cart.

## Production follow-up

- Add cart quantity updates, line removal, cart recovery, and stronger expired
  cart handling.
- Decide whether checkout remains Shopify-hosted and configure checkout/domain
  behavior.
- Add SEO metadata, canonical URLs, structured data, sitemap, and product feed
  support.
- Add caching and revalidation appropriate for inventory and pricing.
- Add analytics, consent handling, monitoring, and error reporting.
- Add deliberate styling and accessibility testing.
- Select a deployment target and replace or configure the Astro adapter for it.
