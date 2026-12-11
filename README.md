<p align="center">
  <img src="docs/logo.png" width="320" alt="Asset Manager logo">
</p>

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
  <img src="docs/screenshots/Screenshot_20261212-060051.Muse.png" width="180" alt="Home — Total Equity, P&L and cash flow">
  <img src="docs/screenshots/Screenshot_20261212-060046.Muse.png" width="180" alt="Home — Portfolio Performance chart and Best Performers">
  <img src="docs/screenshots/Screenshot_20261204-202258.Muse.png" width="180" alt="Home — Portfolio Overview, Best Performers and Asset Allocation">
  <img src="docs/screenshots/Screenshot_20261212-060114.Muse.png" width="180" alt="Settings — General, header and background">
  <img src="docs/screenshots/Screenshot_20261212-060110.Muse.png" width="180" alt="Settings — Profiles">
</div>

*Screenshots show the bundled Demo journal — fictional sample data, not a real portfolio.*

## Why Asset Manager?

Asset Manager is for you if you are...

- 📈 tracking stocks and crypto in one journal
- 💱 holding assets in several currencies
- 📊 wanting XIRR and performance analytics, not just a list of trades
- 🤖 wanting to ask an AI agent about your portfolio in plain language
- 🔒 wanting your data stored in SQLite, under your control

## Features

- ✅ Journal — buys, sells, deposits, withdrawals, dividends, broker fees, stock splits, and warrants/rights (grant → exercise → expiry), with guarded editing and deletion
- ✅ Live prices — refreshed automatically on an adaptive interval (minimum 5 minutes, stretching up to 60 minutes while prices are unchanged)
- ✅ Delisted — mark a position delisted; it is zeroed and the remaining long cost is booked as a realized loss
- ✅ Portfolio views — Home with market value, P&L, XIRR, a Deposit / Withdrawal / Net Cash Flow summary, and a performance chart; Active Positions with per-position detail; History with the full ledger, filter by activity type, search by ticker/label/ID, CSV download, and printing
- ✅ Hideable panels — tap a page header to hide or show its panel: the equity details on Home, Active Positions, Transactions, and Settings
- ✅ Performance chart — total return valued day by day at historical closing prices, with a benchmark line (IHSG by default)
- ✅ Profiles — multiple journals, each with its own trades, prices, FX rates, and settings
- ✅ Multi-currency — base currency, editable FX rates, stablecoins pegged 1:1 to USD; amounts show the currency symbol (Rp for IDR)
- ✅ Lots — quantities are entered in lots, 1 lot = 100 shares
- ✅ Broker fees — default buy/sell fee % in Settings, editable on each trade; older trades keep their own fee snapshot
- ✅ Short lists — pick which currencies and exchanges appear in the pickers (Settings → Currencies / Exchanges), so you only scroll through the ones you use
- ✅ Appearance — server-side themes for header, navigation, and panels, plus page backgrounds including animated Ashfall and Snowfall, or upload your own background image

## Muse AI Agent

Talk to your portfolio in plain language. The built-in Muse AI Agent works through the same actions as the app itself, so anything it does is exactly what you could do by hand.

- **Data entry** — record a buy, sell, deposit, withdrawal, dividend, or fee by telling it what happened ("Bought 2 lots of BBCA at 9,500 on 3 December"), or just send a screenshot of the transaction from your broker — the agent reads it and enters the trade into your portfolio, asking first if anything is unclear. It can also edit or delete a trade, and record stock splits
- **Questions & reports** — ask about your portfolio ("How is AMRT doing?", "What is my XIRR?", "Show my best and worst performers") and it reads your live positions, P&L, and performance chart to answer
- **Prices & currencies** — ask it to refresh prices or exchange rates, or to update an FX rate
- **Profiles** — create, rename, switch, or delete a journal profile, or install the Demo journal
- **Appearance** — change the header, panel, and navigation colors, reorder the Home panels, hide or show a panel, switch the background or the benchmark

The agent only touches your own journal data, and every change it makes goes through the same guarded edits as the app — oversell, later-short, and insufficient-cash checks still apply.

## Coverage

Built for investors and traders wherever they trade — **70 countries, 81 stock exchanges and 46 crypto exchanges, 53 currencies**, with live prices and 9 benchmark indices.

- **Stocks** — 81 exchanges in 70 countries, from NYSE and NASDAQ to IDX, LSE, Xetra, TSE, HKEX, NSE India, B3, and ASX
- **Crypto** — 46 exchanges including Binance, Coinbase, Kraken, OKX, Bybit, KuCoin, and Gemini
- **Currencies** — 53 currencies (IDR, USD, EUR, JPY, GBP, SGD, …) with editable exchange rates, plus USDT, USDC, and DAI stablecoins pegged 1:1 to USD
- **Benchmarks** — IHSG, S&P 500, Nasdaq 100, Dow Jones, Nikkei 225, Hang Seng, FTSE 100, STI, and DAX

<details>
<summary>Full list of exchanges by country</summary>

| Country | Exchange | MIC | Currency |
| --- | --- | --- | --- |
| Argentina | Bolsa de Comercio de Buenos Aires | XBCB | ARS |
| Australia | Australian Securities Exchange | XASX | AUD |
| Austria | Wiener Börse | XWBO | EUR |
| Bahrain | Bahrain Bourse | XBAH | BHD |
| Bangladesh | Dhaka Stock Exchange | XDHA | BDT |
| Belgium | Euronext Brussels | XBRU | EUR |
| Brazil | B3 - Brasil Bolsa Balcao | BVMF | BRL |
| Bulgaria | Bulgarian Stock Exchange | XBUL | BGN |
| Canada | Canadian Securities Exchange | XCNQ | CAD |
| Canada | TSX Venture Exchange | XTSX | CAD |
| Canada | Toronto Stock Exchange | XTSE | CAD |
| Chile | Bolsa de Santiago | XSGO | CLP |
| China | Shanghai Stock Exchange | XSHG | CNY |
| China | Shenzhen Stock Exchange | XSHE | CNY |
| Colombia | Bolsa de Valores de Colombia | XBOG | COP |
| Croatia | Zagreb Stock Exchange | XZAG | EUR |
| Cyprus | Cyprus Stock Exchange | XCYS | EUR |
| Czech Republic | Prague Stock Exchange | XPRA | CZK |
| Denmark | Nasdaq Copenhagen | XCSE | DKK |
| Egypt | Egyptian Exchange | XEGX | EGP |
| Estonia | Nasdaq Tallinn | XTAL | EUR |
| Finland | Nasdaq Helsinki | XHEL | EUR |
| France | EURONEXT Paris | XPAR | EUR |
| Germany | Xetra | XETR | EUR |
| Greece | Athens Stock Exchange | XATH | EUR |
| Hong Kong | Hong Kong Exchange | XHKG | HKD |
| Hungary | Budapest Stock Exchange | XBUD | HUF |
| Iceland | Nasdaq Iceland | XICE | ISK |
| India | Bombay Stock Exchange | XBOM | INR |
| India | National Stock Exchange of India | XNSE | INR |
| Indonesia | Indonesia Stock Exchange | XIDX | IDR |
| Ireland | Euronext Dublin | XDUB | EUR |
| Israel | Tel Aviv Stock Exchange | XTAE | ILS |
| Italy | Borsa Italiana / Milan Stock Exchange | XMIL | EUR |
| Japan | Tokyo Stock Exchange | XTKS | JPY |
| Kenya | Nairobi Securities Exchange | XNAI | KES |
| Kuwait | Boursa Kuwait | XKUW | KWD |
| Latvia | Nasdaq Riga | XRIS | EUR |
| Lithuania | Nasdaq Vilnius | XLIT | EUR |
| Luxembourg | Luxembourg Stock Exchange | XLUX | EUR |
| Malaysia | Bursa Malaysia | XKLS | MYR |
| Mexico | Mexican Stock Exchange | XMEX | MXN |
| Morocco | Casablanca Stock Exchange | XCAS | MAD |
| Netherlands | EURONEXT Amsterdam | XAMS | EUR |
| New Zealand | New Zealand Exchange | XNZE | NZD |
| Nigeria | Nigerian Exchange | XNSA | NGN |
| Norway | Oslo Bors | XOSL | NOK |
| Pakistan | Pakistan Stock Exchange | XPAK | PKR |
| Peru | Bolsa de Valores de Lima | XLIM | PEN |
| Philippines | Philippine Stock Exchange | XPHS | PHP |
| Poland | Warsaw Stock Exchange | XWAR | PLN |
| Portugal | Euronext Lisbon | XLIS | EUR |
| Qatar | Qatar Stock Exchange | XQAT | QAR |
| Romania | Bursa de Valori București | XBSE | RON |
| Russia | Moscow Exchange | MISX | RUB |
| Saudi Arabia | Saudi Exchange | XSAU | SAR |
| Serbia | Belgrade Stock Exchange | XBEL | RSD |
| Singapore | Singapore Exchange | XSES | SGD |
| Slovenia | Ljubljana Stock Exchange | XLJU | EUR |
| South Africa | Johannesburg Stock Exchange | XJSE | ZAR |
| South Korea | Korea Exchange - KOSDAQ | XKOS | KRW |
| South Korea | Korea Exchange - KOSPI | XKRX | KRW |
| Spain | Bolsa de Madrid | XMAD | EUR |
| Sri Lanka | Colombo Stock Exchange | XCOL | LKR |
| Sweden | Nasdaq Stockholm | XSTO | SEK |
| Sweden | Nordic Growth Market | XNGM | SEK |
| Switzerland | SIX Swiss Exchange | XSWX | CHF |
| Taiwan | Taipei Exchange | ROCO | TWD |
| Taiwan | Taiwan Stock Exchange | XTAI | TWD |
| Thailand | Stock Exchange of Thailand | XBKK | THB |
| Tunisia | Bourse de Tunis | XTUN | TND |
| Türkiye | Borsa Istanbul | XIST | TRY |
| United Arab Emirates | Abu Dhabi Securities Exchange | XADS | AED |
| United Arab Emirates | Dubai Financial Market | XDFM | AED |
| United Kingdom | London Stock Exchange | XLON | GBP |
| United States | NASDAQ | XNAS | USD |
| United States | NYSE | XNYS | USD |
| Venezuela | Bolsa de Valores de Caracas | XCAR | VES |
| Vietnam | Hanoi Stock Exchange | XHNX | VND |
| Vietnam | Ho Chi Minh City Stock Exchange | XSTC | VND |
| Vietnam | Unlisted Public Company Market | HNXU | VND |
| Crypto | BITUNIX | BITUNIX | — |
| Crypto | BTCC | BTCC | — |
| Crypto | BTSE | BTSE | — |
| Crypto | BYDFi | BYDFI | — |
| Crypto | Binance | BINANCE | — |
| Crypto | Binance.US | BINANCEUS | — |
| Crypto | BingX | BINGX | — |
| Crypto | Bitazza | BITAZZA | — |
| Crypto | Bitfinex | BITFINEX | — |
| Crypto | Bitget | BITGET | — |
| Crypto | Bithumb | BITHUMB | — |
| Crypto | Bitkub | BITKUB | — |
| Crypto | Bitrue | BITRUE | — |
| Crypto | Bitso | BITSO | — |
| Crypto | Bitstamp | BITSTAMP | — |
| Crypto | Bitvavo | BITVAVO | — |
| Crypto | BloFin | BLOFIN | — |
| Crypto | Bybit | BYBIT | — |
| Crypto | CoinJar | COINJAR | — |
| Crypto | CoinSwitch | COINSWITCH | — |
| Crypto | CoinW | COINW | — |
| Crypto | Coinbase | COINBASE | — |
| Crypto | Crypto.com | CRYPTOCOM | — |
| Crypto | Deepcoin | DEEPCOIN | — |
| Crypto | Delta Exchange India | DELTAIN | — |
| Crypto | Deribit | DERIBIT | — |
| Crypto | Gate | GATE | — |
| Crypto | Gemini | GEMINI | — |
| Crypto | HTX | HTX | — |
| Crypto | KCEX | KCEX | — |
| Crypto | Kraken | KRAKEN | — |
| Crypto | KuCoin | KUCOIN | — |
| Crypto | LBANK | LBANK | — |
| Crypto | MEXC | MEXC | — |
| Crypto | OKX | OKX | — |
| Crypto | Phemex | PHEMEX | — |
| Crypto | Pionex | PIONEX | — |
| Crypto | Poloniex | POLONIEX | — |
| Crypto | Toobit | TOOBIT | — |
| Crypto | UpBit | UPBIT | — |
| Crypto | WEEX | WEEX | — |
| Crypto | WOO X | WOONETWORK | — |
| Crypto | WhiteBIT | WHITEBIT | — |
| Crypto | XT.com | XTCOM | — |
| Crypto | Zoomex | ZOOMEX | — |
| Crypto | bitFlyer | BITFLYER | — |

</details>

## Privacy & Data

- Your journal lives in the Space's SQLite database, under your control — not on your device, and not in a vendor cloud account.
- No broker account, password, or API key is stored in the app. Live prices and FX rates are fetched from public market-data providers.
- The Muse AI Agent only touches your own journal data, through the same guarded edits as the app.

## Tech Stack

TypeScript full-stack app: a React client (`client/`) and server actions (`server/src/actions.ts`) backed by SQLite through Drizzle (`drizzle/`), with the accounting engine in `server/src/engine.ts`.

### Technologies

- **Frontend** — React 19, Recharts, React Query, Zod, Tailwind CSS
- **Backend** — Bun, Drizzle ORM, SQLite
- **Runtime** — Muse TypeScript Space

### Folder Structure

```
asset-manager/
├── client/       # React app (src/, build.mjs, index.html)
├── server/src/   # actions.ts, engine.ts, schema.ts, demo-seed.json
├── drizzle/      # SQLite migrations
├── space.json    # Space slug, targets, daily price-refresh job
└── README.md
```

## Install Muse AI

Asset Manager runs inside Muse, Meta's personal AI agent, so install Muse first:

- **Web** — open https://muse.ai
- **Android** — Google Play, search for Muse
- **iOS** — App Store, search for Muse
- **Mac** — download from https://ai.meta.com/muse/download/
- **Chrome** — install Muse for Chrome from https://muse.ai/chrome-extension to use Muse in Chrome's side panel

Sign in, then you can chat with your Muse agent and open the spaces it builds for you.

## Deploy Asset Manager

Asset Manager is a Muse TypeScript Space — it runs on the Muse Space runtime, not on a generic web host, and there is no `deploy` command in this repo.

1. Install Muse AI (above).
2. Download this repository (Code → Download ZIP) or clone it.
3. In Muse, give the source to your Muse agent and ask it to deploy it as a new Space.
4. The agent builds the Space (slug `asset-manager`) and enables the daily price-refresh job (`asset-manager-daily-prices` in `space.json`).
5. Open the Space in Muse. A fresh install starts empty — install the bundled Demo journal (306 fictional trades) from inside the app to explore it, or add your own trades.

> **Warning:** deleting a Space permanently deletes its database and data. And a new deploy reusing the `asset-manager` slug replaces the existing Space — check the slug before deploying, and export your data first if the Space holds real trades.

The `bun install` / `bun run build` commands under Getting Started are for local development checks only. `bun install` needs the `@hatch/space-sdk` tarball, which only exists on the Muse hosting platform — see Getting Started.

## Getting Started

```sh
bun install
bun run typecheck   # tsc --noEmit for client and server
bun test            # unit tests
bun run build       # server bundle + client bundle
```

This project runs on the Muse Space runtime. Outside that runtime, the `@hatch/space-sdk` dependency is a local tarball that only exists on the hosting platform — provide the SDK package yourself (or stub the small `defineAction` / `createActionClient` surface) before `bun install` can succeed. The daily price refresh is driven by a scheduled job (`asset-manager-daily-prices` in `space.json`); outside the platform, call the `refreshPrices` action on your own schedule. A fresh install starts empty; install the bundled Demo journal (306 fictional trades, base currency USD) from inside the app to explore it, or add your own trades to begin.

## FAQ

- **I just deployed it and it's empty. Is something wrong?** No — a fresh install starts empty. Install the bundled Demo journal (306 fictional trades) from inside the app to explore it, or add your own trades.
- **Where is my data stored?** In the Space's SQLite database — see [Privacy & Data](#privacy--data). It is not stored on your device.
- **What happens if I delete the Space?** Deleting a Space permanently deletes its database and data. Export your journal first if it holds real trades.
- **Can I deploy it again under the same name?** Yes, but a new deploy reusing the `asset-manager` slug replaces the existing Space — check the slug before deploying, and export your data first.

## Contributing

Contributions are welcome — open an issue or a pull request.

## License

This project is licensed under the Apache License 2.0 — see the [LICENSE](LICENSE) file for details.
