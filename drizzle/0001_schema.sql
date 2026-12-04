CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE profiles (
  name TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE profile_meta (
  profile TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (profile, key)
);
--> statement-breakpoint
CREATE TABLE trades (
  profile TEXT NOT NULL,
  id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  date TEXT NOT NULL,
  ticker TEXT,
  mic TEXT,
  action TEXT NOT NULL,
  sub_action TEXT,
  dest_ticker TEXT,
  qty REAL,
  price REAL,
  fee_pct REAL,
  currency TEXT,
  amount REAL,
  fx_to_idr REAL NOT NULL DEFAULT 1,
  label TEXT,
  linked_exercise_id TEXT,
  consolidated_into TEXT,
  merged_from TEXT,
  is_split INTEGER NOT NULL DEFAULT 0,
  split_from TEXT,
  split_ratio TEXT,
  split_date TEXT,
  split_role TEXT,
  no_cash INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (profile, id)
);
--> statement-breakpoint
CREATE INDEX idx_trades_profile_date_seq ON trades(profile, date, seq);
--> statement-breakpoint
CREATE TABLE price_cache (
  profile TEXT NOT NULL,
  symbol TEXT NOT NULL,
  price REAL,
  prev_close REAL,
  currency TEXT,
  company_name TEXT,
  price_date TEXT,
  ts TEXT,
  source TEXT,
  PRIMARY KEY (profile, symbol)
);
--> statement-breakpoint
CREATE TABLE position_status (
  profile TEXT NOT NULL,
  ticker TEXT NOT NULL,
  mic TEXT NOT NULL,
  status TEXT NOT NULL,
  PRIMARY KEY (profile, ticker, mic)
);
--> statement-breakpoint
CREATE TABLE ref_table (
  country TEXT,
  country_code TEXT,
  exchange TEXT,
  mic TEXT PRIMARY KEY,
  suffix_yahoo TEXT,
  prefix_tradingview TEXT,
  currency TEXT,
  currency_symbol TEXT
);
--> statement-breakpoint
CREATE TABLE portfolio_daily (
  profile TEXT NOT NULL,
  date TEXT NOT NULL,
  value REAL NOT NULL,
  realized REAL NOT NULL,
  unrealized REAL NOT NULL,
  deposits REAL NOT NULL,
  buy_cost REAL NOT NULL,
  computed_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (profile, date)
);
