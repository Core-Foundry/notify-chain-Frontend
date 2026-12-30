This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Data and Stellar integration

The app reads and writes through its own API routes (`/api/rules`, `/api/watchlist`, `/api/channels`, `/api/events`). Data is stored in `.data/db.json`; set `NOTIFY_CHAIN_DATA_DIR` to change the folder.

- **Demo mode** (default): starts from the sample data in `src/lib/mock-data.ts`.
- **Live mode**: set `NEXT_PUBLIC_NOTIFY_CHAIN_CONTRACT_ID` (and optionally `NEXT_PUBLIC_STELLAR_RPC_URL`, default testnet) in `.env.local`. The event feed then comes from Soroban RPC for that contract and any active Stellar contracts on the watchlist. Rules match on contract and event name only; conditions are not evaluated and nothing is delivered yet.

The API has **no authentication**, and the file store needs a single server with a writable disk. Do not expose it publicly as is.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
