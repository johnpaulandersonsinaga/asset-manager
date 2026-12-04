import { integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const profiles = sqliteTable("profiles", {
  name: text("name").primaryKey(),
  createdAt: integer("created_at").notNull().default(0),
});

export const profileMeta = sqliteTable("profile_meta", {
  profile: text("profile").notNull(),
  key: text("key").notNull(),
  value: text("value").notNull(),
}, (t) => [primaryKey({ columns: [t.profile, t.key] })]);

export const trades = sqliteTable("trades", {
  profile: text("profile").notNull(),
  id: text("id").notNull(),
  seq: integer("seq").notNull(),
  date: text("date").notNull(),
  ticker: text("ticker"),
  mic: text("mic"),
  action: text("action").notNull(),
  subAction: text("sub_action"),
  destTicker: text("dest_ticker"),
  qty: real("qty"),
  price: real("price"),
  feePct: real("fee_pct"),
  currency: text("currency"),
  amount: real("amount"),
  fxToIDR: real("fx_to_idr").notNull().default(1),
  label: text("label"),
  linkedExerciseId: text("linked_exercise_id"),
  consolidatedInto: text("consolidated_into"),
  mergedFrom: text("merged_from"),
  isSplit: integer("is_split").notNull().default(0),
  splitFrom: text("split_from"),
  splitRatio: text("split_ratio"),
  splitDate: text("split_date"),
  splitRole: text("split_role"),
  noCash: integer("no_cash").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.profile, t.id] })]);

export const priceCache = sqliteTable("price_cache", {
  profile: text("profile").notNull(),
  symbol: text("symbol").notNull(),
  price: real("price"),
  prevClose: real("prev_close"),
  currency: text("currency"),
  companyName: text("company_name"),
  priceDate: text("price_date"),
  ts: text("ts"),
  source: text("source"),
}, (t) => [primaryKey({ columns: [t.profile, t.symbol] })]);

export const positionStatus = sqliteTable("position_status", {
  profile: text("profile").notNull(),
  ticker: text("ticker").notNull(),
  mic: text("mic").notNull(),
  status: text("status").notNull(),
}, (t) => [primaryKey({ columns: [t.profile, t.ticker, t.mic] })]);


export const portfolioDaily = sqliteTable("portfolio_daily", {
  profile: text("profile").notNull(),
  date: text("date").notNull(),
  value: real("value").notNull(),
  realized: real("realized").notNull(),
  unrealized: real("unrealized").notNull(),
  deposits: real("deposits").notNull(),
  buyCost: real("buy_cost").notNull(),
  computedAt: integer("computed_at").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.profile, t.date] })]);

export const logoCache = sqliteTable("logo_cache", {
  symbol: text("symbol").primaryKey(),
  status: text("status").notNull(),
  blobKey: text("blob_key"),
  contentType: text("content_type"),
  sourceUrl: text("source_url"),
  fetchedAt: integer("fetched_at").notNull().default(0),
});

export const refTable = sqliteTable("ref_table", {
  country: text("country"),
  countryCode: text("country_code"),
  exchange: text("exchange"),
  mic: text("mic").primaryKey(),
  suffixYahoo: text("suffix_yahoo"),
  prefixTradingview: text("prefix_tradingview"),
  currency: text("currency"),
  currencySymbol: text("currency_symbol"),
});
