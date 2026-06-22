# necb-db — Neon (Postgres) + Vercel package

Moves the NECB library from flat JSON into Neon Postgres, with a Drizzle schema,
a seed script that loads the existing `necb-library/*.json`, a DB-backed service,
and an example Vercel Edge API route.

## Layout
```
necb-db/
├── src/schema.ts     # Drizzle tables (versioned: code_version column everywhere)
├── src/db.ts         # Neon serverless client + Drizzle
├── src/service.ts    # NECBDbService — async API (categories, getSpaceType, getClimate, getEnvelope…)
├── src/seed.ts       # loads ../necb-library/*.json into Neon
├── app/api/necb/route.ts  # example Next.js Edge route
├── drizzle.config.ts
├── package.json
└── .env.example
```
Place this folder next to `necb-library/` (the seed reads `../necb-library`). Adjust
the `LIB` path in `src/seed.ts` if you put it elsewhere.

## Setup
1. **Create a Neon project** and copy the **pooled** connection string.
2. `cp .env.example .env` and paste it into `DATABASE_URL`.
3. `npm install`
4. `npm run db:push`   → creates the tables.
5. `npm run seed`      → loads all NECB data from the JSON files.

## On Vercel
- Add `DATABASE_URL` in **Project → Settings → Environment Variables** (use the
  pooled `-pooler` host).
- The API route sets `runtime = 'edge'`; the Neon HTTP driver runs on Edge, so no
  extra config is needed. Use `runtime = 'nodejs'` instead if you prefer.
- Run migrations from CI or locally (`db:push`); seeding is a one-off (or wire it
  into a protected admin route).

## Using it
```ts
import { necb, NECBDbService } from './src/service';

await necb.categories();                          // NECB 2020 by default
await necb.getSpaceType('Office', 'Open Office'); // { lpd, occupancyDensity, ... }
await new NECBDbService('NECB 2017').getEnvelope('7A');
```

## Provenance — unchanged from the JSON source
`envelope` rows carry a `verified` boolean seeded from the file's `metadata.verified`
(currently **false** — representative U-values, confirm against NECB Tables 3.2.2.2 /
3.2.2.3). LPD tagged `typical` still needs checking against Table 4.2.1.6; occupancy and
equipment densities are modelling defaults, not NECB requirements.
