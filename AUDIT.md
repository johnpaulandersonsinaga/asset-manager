# Asset Manager — GitHub export audit

Date: 2026-12-04. Source: the live Asset Manager Space (the staged
source tree), copied read-only to a working copy and cleaned there. The
live Space was not touched, nothing was deployed, and the staged source
was not modified.

## 1. File inventory (55 files, 1,295,154 bytes before this file)

```
.gitignore
bun.lock
bunfig.toml
icon.webp
package.json
space.json
tsconfig.base.json
README.md
AUDIT.md
client/build.mjs
client/index.html
client/tsconfig.json
client/src/App.tsx
client/src/AshfallField.tsx
client/src/ColorPicker.tsx
client/src/ErrorBoundary.tsx
client/src/Settings.tsx
client/src/SnowfallField.tsx
client/src/Transactions.tsx
client/src/Widget.tsx
client/src/api.ts
client/src/assets/ashfall-preview.jpg
client/src/assets/finance-doodle.jpg
client/src/assets/noise.png
client/src/background.ts
client/src/benchmark.ts
client/src/chartSeries.ts
client/src/globals.d.ts
client/src/headerColors.ts
client/src/imageShrink.ts
client/src/journal.tsx
client/src/liquidGlass.ts
client/src/main.tsx
client/src/prefs.ts
client/src/purchaseUnit.ts
client/src/shellStyle.ts
client/src/spaceTarget.test.ts
client/src/spaceTarget.ts
client/src/tableStyle.ts
client/src/theme.css
client/src/ui.tsx
drizzle/0001_schema.sql
drizzle/0002_add_logo_cache.sql
drizzle/meta/_journal.json
server/tsconfig.json
server/src/actions.ts
server/src/demo-seed.json
server/src/demo.db
server/src/engine.ts
server/src/engine.test.ts
server/src/net.ts
server/src/net.test.ts
server/src/revision.ts
server/src/revision.test.ts
server/src/schema.ts
```

## 2. Excluded as private or non-shippable

| Item | Size | Why excluded |
| --- | --- | --- |
| `app.db`, `app.db-shm`, `app.db-wal` | 7.2 MB + 32 KB + 124 KB | Live production database with the real portfolio (1,192+ trades) |
| Real-portfolio SQLite export (`server/src`) | 339,968 B | SQLite export of the real portfolio |
| `server/src/seed-data.json` | 217,779 B | Real-portfolio seed (1,192 trades) |
| `blobs/` (23 files) | 600 KB | User's uploaded custom background image + cached company logos |
| `node_modules/` | 133 MB | Dependencies; reinstall with `bun install` |
| `.space-build/`, `.space-build-cvm/` | 952 KB + 1.2 MB | Platform build output |
| `client/dist/`, `client/dist-cvm/`, `server/dist/` | 948 KB + 1.2 MB + 668 KB | Build output |
| `audits/` | 11 MB | Builder audit screenshots and probe data |
| `.harness/` | 40 KB | Platform builder state |
| `AGENTS.md` | 1,068 B | House rules for the agent workspace, not for public |
| `DATA-PLAN.md` | 8,556 B | Internal data plan notes |
| `README.md` (original) | 5,167 B | Replaced by the new GitHub README (it also documented the real-portfolio seed) |
| `.tsbuildinfo` files, `.xmds-icon` | — | Build metadata / platform icon marker |

The old README's own warning is the reason for the seed exclusion: it
stated the real-portfolio seed file "contains real personal financial
data: keep it out of public repositories".

## 3. App name: exactly "Asset Manager"

The user ordered the app to be called "Asset Manager" everywhere. The
following names were found in the source and changed:

| Where | Before | After |
| --- | --- | --- |
| `package.json` → `name` | Platform-generated identifier (old numbered slug) | `asset-manager` |
| `space.json` → `slug` | Old numbered slug | `asset-manager` |
| `space.json` → `managedCronJobs` | Old numbered daily-prices job name | `asset-manager-daily-prices` |
| `client/src/App.tsx` (empty state) | "Load the bundled real-portfolio journal snapshot (1,192 trades) … convert it with the old db-to-seed tool and rebuild." | "Install the bundled Demo journal (306 fictional trades) … or add your own trades to begin." |
| `client/src/Widget.tsx` | "open the app to import your real-portfolio journal" | "open the app to install the Demo journal" |
| `client/src/Settings.tsx` | New-profile placeholder naming the old real portfolio | `e.g. Demo` |
| `server/src/actions.ts` (3 error messages) | "No journal yet — import the real-portfolio journal first." | "No journal yet — install the Demo journal first." |

No occurrence of any other legacy app name existed in the source. The
in-app title, `space.json` name, and `client/index.html` title were
already "Asset Manager" and were left unchanged. One deliberate
exception: `package.json` uses the slug form `asset-manager` because
npm package names cannot contain spaces; the display name is
"Asset Manager" everywhere else. Final checks for the removed
portfolio name, the old numbered slug, and legacy app names across
the shipped tree (code, data, and docs): **0 hits each**.

## 4. Translations (English only)

The user-visible UI was already entirely in English: no Indonesian
labels, toasts, or settings strings were found, and the Demo seed
labels are English ("Free warrant bonus", "FICTIONAL DEMO 2024-2026 -
not a real transaction", …). The string "Bea Meterai" does not occur
anywhere in the shipped tree. One functional exception was kept on
purpose:

- `server/src/engine.ts` month-name parser keys (`januari`,
  `februari`, `maret`, `mei`, `juni`, `juli`, `agustus`, `september`,
  `oktober`, `november`, `desember`, plus short forms `jan`, `feb`,
  `mar`, `apr`, `agt`, `agu`, `sep`, `okt`, `nov`, `des`) map
  Indonesian month names to month numbers so `dd/mm/yyyy` and
  Indonesian-format dates in imported data still parse. They are
  lookup keys, never shown to the user, and the Demo data regression
  tests pin this behaviour. They were kept; a grep for any other
  Indonesian word outside this parser returns **0 hits**.

## 5. Dead code and comments removed

- The real-portfolio seed action (2,815 characters) plus its seed-data
  import line — the real-portfolio seed it loaded is not shipped, so
  the action cannot work. The empty state in `App.tsx` now calls
  `installDemoProfile` instead (mutation renamed `seedMutation` →
  `demoMutation`, 8 references).
- `server/src/widgetChart.ts` and `server/src/widgetChart.test.ts` —
  the chart helpers (`widgetAggregate`, `widgetLttbIndices`,
  `WIDGET_CHART_MAX_POINTS`) were used by nothing in production; only
  their own test file imported them, and no action imports the module.
- `IconSliders` in `client/src/ui.tsx` — exported icon component with
  no call site anywhere in the tree.
- `client/src/theme.css`: the `.sub-delta` rule and the entire `.dk`
  desktop-view block (6,238 characters, classes `dk-bar`, `dk-btn`,
  `dk-card`, `dk-ccy`, `dk-form`, `dk-stats`, `dk-tag`, `dk-tbl`,
  `dk-tbl-wrap`), plus the `.dk-bar button` selector in the print
  rule. No component renders those classes anymore.
- Comments: an automated pass stripped all line, block, and HTML
  comments from 36 `.ts` / `.tsx` / `.mjs` / `.css` / `.html` files
  (536,709 → 517,006 bytes, 19,703 bytes removed), and a second pass
  removed the 24 line comments embedded in the GLSL shader sources
  inside `AshfallField.tsx` and `SnowfallField.tsx`. Final state:
  block comments = 0, HTML comments = 0, and every remaining `//`
  is inside a string literal (an `https://…` URL or a regex), not a
  comment.
- `widgetInstance` (used by `spaceTarget.test.ts`) and the `LOCAL-ONLY`
  exports (used within their own modules) were checked and kept.

## 6. Demo data verification

`server/src/demo.db` (md5 `d6da04c09ca356ec0e5c8eb123b65d4c`):

- `PRAGMA integrity_check` → `ok`
- Trades: **306** (IDs `TRX-00001`–`TRX-00318`, first trade a
  `DEPOSIT` of 500,000,000 on 2024-03-10, last trade a `BUY` of
  `BTCUSDC` on 2026-10-31)
- Meta: `base_currency = USD`, `buy_fee_pct = 0.15`,
  `sell_fee_pct = 0.25`, `revision = 38`, `next_seq = 319`
- Reference table: 127 exchanges; price cache: 0 rows (rebuilds live)
- `server/src/demo-seed.json` matches it exactly: 306 trades, same
  trade IDs in the same order, same meta, profile `"Demo"`. It is the
  file the `installDemoProfile` action reads; `demo.db` itself is
  never read at runtime and is shipped for reference only.
- No real-portfolio rows: every trade belongs to the fictional Demo
  journal, labelled as such.

## 7. Verification results

| Check | Result |
| --- | --- |
| `tsc --noEmit -p client/tsconfig.json` | **0 errors** |
| `tsc --noEmit -p server/tsconfig.json` | **0 errors** |
| `bun test` | **32 pass, 0 fail** (368 `expect()` calls, 4 files: engine, net, revision, spaceTarget). All tests use synthetic data only. |
| Server bundle (`bun build ./server/src/actions.ts --target=bun`) | **OK** — 197 modules, 0.43 MB |
| Client bundle (`bun ./client/build.mjs`) | **Blocked by the platform guard** ("This web artifact cannot be built by hand"), as in past exports. The client builds only through the platform builder. |
| Grep for the removed portfolio name (case-insensitive) | **0** |
| Grep for the old numbered slug | **0** |
| Grep for legacy app names | **0** |
| Grep email addresses | **0** |
| Grep `password=` / `api_key=` / `secret=` / `bearer …` assignments | **0** |
| Grep Indonesian user-visible strings | **0** (only the `engine.ts` date-parser keys in §4) |
| Defaults in shipped constants | Background Snowfall/Cover, Header `#e9e9e9` 0%/0px, Shell `#f3f1f1` 0%/0px, Panels `#fffefe` 61%/10px, order unit Lot ×100, benchmark IHSG — present in both `client/src/*.ts` and `server/src/actions.ts` |
| `.gitignore` vs `demo.db` | `demo.db` is **not** excluded (explicit note in `.gitignore`); `app.db`, `*.db-shm`, `*.db-wal` are excluded |

## 8. Known limitations (not verified / not changed)

- The client bundle could not be built by hand here (platform guard,
  §7). Typecheck and the server bundle passed, and the 32 unit tests
  pass, but a full end-to-end client build was not run.
- `@hatch/space-sdk` is a `file:` dependency pointing at a tarball
  path that only exists on the hosting platform
  (`file:/opt/hatch/skills/spaces/ts-runtime/dist/space-sdk.tgz`).
  Outside that runtime `bun install` needs the SDK provided another
  way; this is documented in the README.
- The scheduled daily price refresh (`asset-manager-daily-prices` in
  `space.json`) is a platform cron; outside the platform, call the
  `refreshPrices` action on your own schedule.
- `hatch` identifiers (`hatch_view`, `hatch_size`, `hatch_target`,
  `data-generated-space-root`, `spaceQueryClient`) remain in the code:
  they are runtime wiring for the Space platform, not branding or
  private data.
- Live Reset-button behaviour was not re-tested in this export; the
  defaults above were verified in the shipped constants only (the
  live check is a separate user step).
