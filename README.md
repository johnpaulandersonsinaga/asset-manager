# Asset Manager

Created by **John Paul Anderson**.

Asset Manager is an AI-powered portfolio management and tracking application featuring Muse AI Agent, an intelligent assistant designed to manage portfolio data through natural language interactions. Users can create, view, update, and manage asset entries, maintain investment records, monitor portfolio performance, and organize asset allocations through an intuitive dashboard.

> **Demo data only.** This repository ships with a fictional Demo journal
> (306 trades, base currency USD) as sample data. It contains no real
> portfolio, no real account, and no personal information. A fresh install
> starts empty; install the Demo journal from inside the app to explore it,
> or add your own trades to begin.

## What it does

- **Journal** — Record buys, sells, deposits, withdrawals, dividends, fees,
  warrants, and rights, including grants, exercises, and expiries. Exercises
  automatically create the two linked ledger rows (write-off plus the
  no-cash buy of the destination shares). Editing and deletion are guarded
  (oversell, later-short, and insufficient-cash checks), and a delete is
  preceded by a restorable backup snapshot.
- **Live prices** — Refreshes prices from TradingView (websocket snapshot,
  with a scanner fallback) on an adaptive interval: every 2 minutes at
  fastest, stretching up to 60 minutes when no price has changed.
- **Portfolio views** — Home with market value, today's unrealized P&L,
  total investment, unrealized P&L, all-time return and XIRR, a Portfolio
  Performance chart, best/underperformers, and asset allocation; Active
  Positions with sortable columns and per-position detail (including
  delisted/suspended handling and stock splits); History with the full
  transaction list, CSV download, and printing. Large values are shown in
  compact M/B/T format.
- **Performance chart** — The portfolio line is total return (realized plus
  unrealized P&L), valued day by day at each holding's historical daily
  closing price from Yahoo Finance. Percentages are the change in total P&L
  divided by the portfolio value at the start of the period shown, with the
  legend shown to two decimals. One portfolio state snapshot per day is
  stored in the database and recomputed at most every 12 hours (or when the
  journal changes). Longer ranges are aggregated from the daily series
  (weekly buckets up to 5 years, monthly to 10 years, quarterly beyond),
  keeping each window's first day as the anchor, and downsampled with LTTB
  to the chart's rendered width. A benchmark index line (IHSG by default)
  can be chosen under Settings → Benchmark.
- **Profiles** — Multiple journal profiles, each with its own trades,
  prices, FX rates, and settings. The bundled Demo profile can be installed
  from inside the app.
- **Currencies and FX** — Base currency, exchange rates with manual editing,
  and stablecoins pegged 1:1 to USD.
- **Appearance** — Server-side settings for the header, bottom navigation,
  and panels (color, opacity, blur) with a color picker, plus page
  backgrounds: a finance doodle pattern, an uploaded custom image, or the
  animated WebGL backgrounds **Ashfall** (falling ash over ember smoke)
  and **Snowfall** (falling snow over cold blue mist). Image backgrounds
  have a size setting (Auto, Cover, Contain, Stretch/Fill, Tile/Repeat,
  Center, Fit).
- **Widget** — A home-screen widget (small, medium, large, and watch
  sizes) that mirrors the Home page's topmost panel — the Portfolio
  Performance chart at the default panel order, or the overview,
  performers, or allocation panel if the panel order is changed. It reads
  one small server-computed payload (a few KB at most), never the full
  journal state.

## Default settings

These are the built-in defaults (what Settings → Reset restores):

| Setting | Default |
| --- | --- |
| Background | Snowfall, size Cover |
| Header | `#e9e9e9`, opacity 0%, blur 0px |
| Bottom navigation (Shell) | `#f3f1f1`, opacity 0%, blur 0px |
| Panels | `#fffefe`, opacity 61%, blur 10px |
| Order unit | Lot (1 lot = 100 shares) |
| Benchmark | IHSG |
| Base currency | IDR |
| Buy fee / Sell fee | 0.15% / 0.25% |

## Seed data

- `server/src/demo-seed.json` — the Demo profile seed (306 fictional
  trades, base currency USD). This is the only transaction data in the
  repository.
- `server/src/demo.db` — a SQLite export of the same Demo journal, kept
  for reference. The app never reads it at runtime; the Demo profile is
  installed from `demo-seed.json`.

Caches (logos, prices, daily portfolio snapshots) start empty and rebuild
automatically at runtime.

## Reliability notes

- Saving the journal claims the revision with one atomic compare-and-swap
  UPDATE; a concurrent writer gets a "changed elsewhere" error and writes
  nothing. A failed write hands the revision back.
- All outbound requests (Yahoo, TradingView, FX feed, logos) time out after
  8–10 seconds. The FX feed falls back to a mirror and is validated.
- The widget never waits on the network: it serves stored daily rows and
  cached benchmark data, caches its last payload locally, and shows an error
  card instead of loading forever.
- "Today" follows the Asia/Jakarta market day.

## Tech

TypeScript full-stack app: a React client (`client/`) and server actions
(`server/src/actions.ts`) backed by SQLite through Drizzle (`drizzle/`),
with the accounting engine in `server/src/engine.ts`.

## Getting started

This project was built as a Muse TypeScript Space, so it runs on the
Muse Space runtime:

```sh
bun install
bun run typecheck   # tsc --noEmit for client and server
bun test            # unit tests
bun run build       # server bundle + client bundle
```

Notes for running it outside that runtime:

- The `@hatch/space-sdk` dependency is published as a local tarball
  (`file:/opt/hatch/skills/spaces/ts-runtime/dist/space-sdk.tgz`) that
  only exists on the platform that hosts the Space. Outside that runtime
  you need to provide the SDK package yourself (or stub the small
  `defineAction` / `createActionClient` surface) before `bun install`
  can succeed.
- The client bundle is produced by `bun ./client/build.mjs`, which calls
  the platform builder; on a plain checkout it refuses with
  "This web artifact cannot be built by hand." The server bundle
  (`bun build ./server/src/actions.ts --target=bun`) builds standalone.
- The daily price refresh is driven by a scheduled job
  (`asset-manager-daily-prices` in `space.json`); outside the platform,
  call the `refreshPrices` action on your own schedule.
