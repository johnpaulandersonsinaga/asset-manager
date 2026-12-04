# Asset Manager

**An AI-powered portfolio tracker and trading journal.** Record every trade, watch your portfolio grow, and ask your AI agent about it.

[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Bun](https://img.shields.io/badge/Bun-000000?logo=bun&logoColor=white)](https://bun.sh)
[![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-C5F74F)](https://orm.drizzle.team)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)

Asset Manager is an AI-powered portfolio management and tracking application featuring Muse AI Agent, an intelligent assistant designed to manage portfolio data through natural language interactions. Users can create, view, update, and manage asset entries, maintain investment records, monitor portfolio performance, and organize asset allocations through an intuitive dashboard.

> **Note:** Asset Manager was built as a Muse TypeScript Space, so it runs on the Muse Space runtime. Running it outside that runtime needs the Space SDK provided another way — see [Getting started](#getting-started).

## Screenshots

<div align="center">
  <img src="docs/screenshots/Screenshot_20261204-202251.Muse.png" width="180" alt="Home — Total Equity and Portfolio Performance">
  <img src="docs/screenshots/Screenshot_20261204-202258.Muse.png" width="180" alt="Home — Portfolio Overview, Best Performers and Asset Allocation">
  <img src="docs/screenshots/Screenshot_20261204-202307.Muse.png" width="180" alt="Active Positions">
  <img src="docs/screenshots/Screenshot_20261204-202319.Muse.png" width="180" alt="History — transaction ledger">
  <img src="docs/screenshots/Screenshot_20261204-202314.Muse.png" width="180" alt="Position detail">
</div>

*Screenshots show the bundled Demo journal — fictional sample data, not a real portfolio.*

## Why Asset Manager?

Asset Manager is for you if you are...

- 📈 tracking stocks and crypto in one journal
- 💱 holding assets in several currencies
- 📊 wanting XIRR and performance analytics, not just a list of trades
- 🤖 wanting to ask an AI agent about your portfolio in plain language
- 🔒 wanting your data stored locally in SQLite, under your control

## Features

- ✅ Journal — buys, sells, deposits, withdrawals, dividends, fees, warrants, and rights, with guarded editing and deletion
- ✅ Live prices — refreshed automatically on an adaptive interval
- ✅ Portfolio views — Home with market value, P&L, XIRR and a performance chart; Active Positions with per-position detail; History with the full ledger, CSV download, and printing
- ✅ Performance chart — total return valued day by day at historical closing prices, with a benchmark line (IHSG by default)
- ✅ Profiles — multiple journals, each with its own trades, prices, FX rates, and settings
- ✅ Multi-currency — base currency, editable FX rates, stablecoins pegged 1:1 to USD
- ✅ Appearance — server-side themes for header, navigation, and panels, plus page backgrounds including animated Ashfall and Snowfall

## Muse AI Agent

Talk to your portfolio in plain language. The built-in Muse AI Agent works through the same actions as the app itself, so anything it does is exactly what you could do by hand.

- **Data entry** — record a buy, sell, deposit, withdrawal, dividend, or fee by telling it what happened ("Bought 2 lots of BBCA at 9,500 on 3 December"), or just send a screenshot of the transaction from your broker — the agent reads it and enters the trade into your portfolio, asking first if anything is unclear. It can also edit or delete a trade, and record stock splits
- **Questions & reports** — ask about your portfolio ("How is AMRT doing?", "What is my XIRR?", "Show my best and worst performers") and it reads your live positions, P&L, and performance chart to answer
- **Prices & currencies** — ask it to refresh prices or exchange rates, or to update an FX rate
- **Profiles** — create, rename, switch, or delete a journal profile, or install the Demo journal
- **Appearance** — change the header, panel, and navigation colors, reorder the Home panels, switch the background or the benchmark

The agent only touches your own journal data, and every change it makes goes through the same guarded edits as the app — oversell, later-short, and insufficient-cash checks still apply.

## Tech Stack

TypeScript full-stack app: a React client (`client/`) and server actions (`server/src/actions.ts`) backed by SQLite through Drizzle (`drizzle/`), with the accounting engine in `server/src/engine.ts`.

## Getting Started

```sh
bun install
bun run typecheck   # tsc --noEmit for client and server
bun test            # unit tests
bun run build       # server bundle + client bundle
```

This project runs on the Muse Space runtime. Outside that runtime, the `@hatch/space-sdk` dependency is a local tarball that only exists on the hosting platform — provide the SDK package yourself (or stub the small `defineAction` / `createActionClient` surface) before `bun install` can succeed. The daily price refresh is driven by a scheduled job (`asset-manager-daily-prices` in `space.json`); outside the platform, call the `refreshPrices` action on your own schedule. A fresh install starts empty; install the bundled Demo journal (306 fictional trades, base currency USD) from inside the app to explore it, or add your own trades to begin.

## Contributing

Contributions are welcome — open an issue or a pull request.

## License

This project is licensed under the Apache License 2.0 — see the [LICENSE](LICENSE) file for details.
