import { describe, expect, test } from "bun:test";
import { createEngine, currencySymbolFor, localDateKey, type Trade } from "./engine";
import demo from "./demo-seed.json";
const ref = [
  {
    country: "INDONESIA",
    country_code: "ID",
    exchange: "Indonesia Stock Exchange",
    mic: "XIDX",
    suffix_yahoo: ".JK",
    prefix_tradingview: "IDX:",
    currency: "IDR",
    currency_symbol: "Rp",
  },
];

function journal(trades: Trade[]) {
  return createEngine({
    trades,
    prices: {},
    fxToIDR: { IDR: 1 },
    baseCurrency: "IDR",
    buyFeePct: 0.15,
    sellFeePct: 0.25,
    positionStatus: {},
    refTable: ref,
  });
}

const DEPOSIT: Trade = {
  id: "TRX-00001",
  seq: 1,
  date: "2024-01-02",
  action: "DEPOSIT",
  currency: "IDR",
  amount: 100_000_000,
  fxToIDR: 1,
};
const BUY: Trade = {
  id: "TRX-00002",
  seq: 2,
  date: "2024-01-03",
  action: "BUY",
  ticker: "BBCA",
  mic: "XIDX",
  qty: 1000,
  price: 5000,
  feePct: 0.15,
  fxToIDR: 1,
};
const SELL: Trade = {
  id: "TRX-00003",
  seq: 3,
  date: "2024-06-03",
  action: "SELL",
  ticker: "BBCA",
  mic: "XIDX",
  qty: 400,
  price: 6000,
  feePct: 0.25,
  fxToIDR: 1,
};

describe("cash, cost basis and realized P&L (hand-computed)", () => {
  test("deposit then buy: fee is charged on top and capitalised into cost", () => {
    const e = journal([DEPOSIT, BUY]);

    expect(e.calculateCashBalanceIDR()).toBe(100_000_000 - 5_007_500);
    const pos = Object.values(e.calculatePositions())[0];
    expect(pos?.ticker).toBe("BBCA");
    expect(pos?.qty).toBe(1000);
    expect(pos?.totalBuyCostBase).toBeCloseTo(5_007_500, 6);
  });

  test("partial sell: proceeds net of fee, realized = proceeds - average cost", () => {
    const e = journal([DEPOSIT, BUY, SELL]);

    expect(e.calculateCashBalanceIDR()).toBe(100_000_000 - 5_007_500 + 2_394_000);

    expect(e.realizedTotal()).toBeCloseTo(2_394_000 - 2_003_000, 6);
    const pos = Object.values(e.calculatePositions())[0];
    expect(pos?.qty).toBe(600);
    expect(pos?.totalBuyCostBase).toBeCloseTo(600 * 5007.5, 6);
  });

  test("heldQtyBefore reports what was available at the sell date", () => {
    const e = journal([DEPOSIT, BUY, SELL]);
    expect(e.heldQtyBefore(SELL)).toBe(1000);
  });

  test("gross deposits ignore trading activity", () => {
    expect(journal([DEPOSIT, BUY, SELL]).grossDepositsIDR()).toBe(100_000_000);
  });
});

describe("quoteCurrency", () => {
  const e = createEngine({
    trades: [],
    prices: {},
    fxToIDR: { IDR: 1, INR: 198.4, USD: 16_000, USDT: 16_000 },
    baseCurrency: "IDR",
    buyFeePct: 0.15,
    sellFeePct: 0.25,
    positionStatus: {},
    refTable: [
      ...ref,
      {
        country: "CRYPTO",
        country_code: "AE",
        exchange: "Binance",
        mic: "BNCX",
        suffix_yahoo: "",
        prefix_tradingview: "BINANCE:",
        currency: "",
        currency_symbol: "",
      },
    ],
  });

  test("an equity ticker ending in a currency code keeps the exchange currency (WINR is IDR, not INR)", () => {
    expect(e.quoteCurrency("WINR", "XIDX")).toBe("IDR");
    const winrBuy: Trade = {
      id: "TRX-00009",
      seq: 9,
      date: "2026-12-10",
      action: "BUY",
      ticker: "WINR",
      mic: "XIDX",
      qty: 71_300,
      price: 14,
      feePct: 0.15,
      fxToIDR: 1,
    };
    expect(e.tradeFxToIDR(winrBuy)).toBe(1);
  });

  test("crypto pairs still resolve their quote currency from the ticker suffix", () => {
    expect(e.quoteCurrency("BTCUSDT", "BNCX")).toBe("USDT");
    expect(e.quoteCurrency("BTC", "BNCX")).toBe("");
  });
});

describe("XIRR", () => {
  const e = journal([DEPOSIT]);

  test("one-year 10% flow (2024 is a leap year: 366 days) is ~9.97%", () => {
    const r = e.xirr([
      { amount: -100, date: "2024-01-01" },
      { amount: 110, date: "2025-01-01" },
    ]);
    expect(r).not.toBeNull();
    expect(r as number).toBeCloseTo((Math.pow(1.1, 365 / 366) - 1) * 100, 3);
  });

  test("needs both an outflow and an inflow", () => {
    expect(e.xirr([{ amount: -100, date: "2024-01-01" }, { amount: -50, date: "2024-02-01" }])).toBeNull();
    expect(e.xirr([{ amount: -100, date: "2024-01-01" }])).toBeNull();
  });

  test("legacy dd/mm/yyyy dates give the same answer as ISO dates", () => {
    const iso = e.xirr([
      { amount: -100, date: "2024-01-01" },
      { amount: 110, date: "2025-01-13" },
    ]);
    const legacy = e.xirr([
      { amount: -100, date: "01/01/2024" },
      { amount: 110, date: "13/01/2025" },
    ]);
    expect(legacy).toBeCloseTo(iso as number, 9);
  });

  test("an unparseable date yields null instead of NaN", () => {
    expect(e.xirr([{ amount: -100, date: "not a date" }, { amount: 110, date: "2025-01-01" }])).toBeNull();
  });
});

describe("currencySymbolFor", () => {
  test("IDR displays as Rp, other currencies keep their own symbol", () => {
    expect(currencySymbolFor("IDR")).toBe("Rp");
    expect(currencySymbolFor("USD")).toBe("$");
    expect(currencySymbolFor("EUR")).toBe("€");
    expect(currencySymbolFor("SGD")).toBe("S$");
  });

  test("a stored reference-table symbol wins, except IDR stays Rp", () => {
    expect(currencySymbolFor("USD", "US$")).toBe("US$");
    expect(currencySymbolFor("IDR", "IDR")).toBe("Rp");
    expect(currencySymbolFor("USD", "")).toBe("$");
  });

  test("unknown codes fall back to the code, empty stays empty", () => {
    expect(currencySymbolFor("XYZ")).toBe("XYZ");
    expect(currencySymbolFor("")).toBe("");
  });
});

describe("localDateKey", () => {
  test("uses the Jakarta market day, not the server's time zone", () => {

    expect(localDateKey(new Date("2026-11-30T20:00:00Z"))).toBe("2026-12-01");
    expect(localDateKey(new Date("2026-11-30T16:59:00Z"))).toBe("2026-11-30");
  });
});

describe("bundled demo journal (regression pins)", () => {
  const d = demo as unknown as {
    trades: Trade[];
    prices: Record<string, never>;
    positionStatus: Record<string, string>;
    refTable: never;
    meta: {
      baseCurrency: string;
      buyFeePct: number;
      sellFeePct: number;
      fx: { rates: Record<string, number> };
    };
  };
  const e = createEngine({
    trades: d.trades,
    prices: d.prices,
    fxToIDR: d.meta.fx.rates,
    baseCurrency: d.meta.baseCurrency,
    buyFeePct: d.meta.buyFeePct,
    sellFeePct: d.meta.sellFeePct,
    positionStatus: d.positionStatus,
    refTable: d.refTable,
  });

  test("seed is internally consistent", () => {
    const ids = d.trades.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(d.trades.length).toBe(306);
    for (const t of d.trades) expect(t.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test("headline figures do not drift", () => {
    expect(Object.keys(e.calculatePositions()).length).toBe(25);
    expect(e.calculateCashBalanceIDR()).toBeCloseTo(15_472_084_184.53, 0);
    expect(e.grossDepositsIDR()).toBeCloseTo(19_096_436_352.82, 0);
    expect(e.realizedTotal()).toBeCloseTo(28_739.3056, 3);
  });

  test("cash never runs negative at any point of the journal", () => {
    expect(e.cashRunningLowIDR().low).toBeGreaterThanOrEqual(0);
  });
});
