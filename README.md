# Primal Shopify App

The Primal 500 app inside the Shopify admin. Staff manage members here, and the app keeps the shop's access token for the backend.

## Architecture

This app is the OAuth gateway for Shopify Admin API access:

```
Merchant installs app
        │
        ▼
OAuth flow (this app)
        │
        ▼
Token stored in Supabase (shopify_sessions table)
        │
        ▼
Backend (aura-shopify) reads token for Admin API calls
```

## Key Components

- **OAuth Handler**: `/auth` routes handle Shopify OAuth flow
- **Session Storage**: Tokens stored in Supabase `shopify_sessions` table
- **Account block** (`extensions/your-place`): shows members their number and seat in their Shopify account. It reads the `primal.*` customer fields that `aura-shopify` writes. It shows nothing to anyone without a seat. It needs the scope `customer_read_customers`: after the release, open the app in each shop's admin and approve it, then add the block once per shop under Settings > Checkout > Customize > Orders.
- **Members page** (`/app/members`): staff find, add, edit, suspend, remove and bring back members. See below.
- **Tests**: `npm test`

## Members page

The page only shows and asks. Every membership rule lives in the backend (`aura-shopify`, `/api/admin/members`).

- **Who may use it**: anybody who can open this app in the Shopify admin. There is no second list of people. To take the page away from someone, take the app away from them in Shopify under Settings > Users.
- **How the backend knows them**: the app checks Shopify's session token and passes it on as `Authorization: ShopifySession <token>`. The backend checks it again and writes the Shopify staff id into the member's history.
- **Which backend**: one app serves both shops, so the shop decides. The list is in `app/backend.server.ts`. A shop that is not in it gets an error, never production.
- **What the backend needs**: its `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET` and `SHOPIFY_STORE_DOMAIN` must belong to this app and that shop.

Orders and customers are in the Shopify admin itself, Auto Ships in the Appstle app and reviews in the Judge.me app. The app's home page links to them. The old member site only forwards to the shop now.

## Database

This app writes to the shared Supabase database (owned by `aura-shopify` repo).

**Table**: `shopify_sessions`
- `id`: Shopify session ID
- `shop`: Store domain (e.g., primal500.myshopify.com)
- `access_token`: OAuth access token for Admin API
- `scope`: Granted permissions
- `is_online`: true=user session, false=offline token

## Development

```bash
# Install dependencies
npm install

# Run local development
npm run dev

# Deploy to Shopify
npm run deploy
```

## Environment Variables

`scripts/check-env.mjs` lists the required variables and stops a Vercel build when one is missing.

## Deployment

- **App pages**: Vercel. Pushes to `main` do not deploy (`vercel.json`), so a release is a deliberate step.
- **Config and extensions**: `shopify app deploy`, run for both shops by `.github/workflows/deploy.yml` on every push to `main` and on every release. Put `[workflow-only]` in the commit message to skip it, for example when only pages changed.
- **Access token**: GitHub secret `SHOPIFY_SERVICE_ACCOUNT_TOKEN`, valid for at most 180 days (the current one until June 17, 2027). Create a new one in the Shopify organization settings under Security, then run the workflow by hand with "Release" off. That uploads a version without changing the shops.

## Related Repos

- [aura-shopify](https://github.com/primal-meat-club/aura-shopify) - Main platform (owns Supabase schema)
