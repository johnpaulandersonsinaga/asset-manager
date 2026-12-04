import { useEffect, useMemo, useReducer } from "react";
import { STABLECOINS, type RefRow } from "../../server/src/engine";


export interface DisplayPrefs {
  currencies: string[];
  exchanges: string[];
}

const KEY = "tj_display_prefs_v1";
export const DEFAULT_DISPLAY_CURRENCIES = ["IDR", "USD", "USDT"];
export const DEFAULT_DISPLAY_EXCHANGES = ["BINANCE", "XASX", "XIDX", "XNAS", "XNYS"];

let raw: DisplayPrefs | null = null;
const listeners = new Set<() => void>();

function loadRaw(): DisplayPrefs {
  if (raw) return raw;
  try {
    const p = JSON.parse(window.localStorage.getItem(KEY) || "null") as DisplayPrefs | null;
    if (p && (Array.isArray(p.currencies) || Array.isArray(p.exchanges))) {
      raw = {
        currencies: Array.isArray(p.currencies) ? p.currencies : [],
        exchanges: Array.isArray(p.exchanges) ? p.exchanges : [],
      };
      return raw;
    }
  } catch {

  }
  raw = { currencies: [], exchanges: [] };
  return raw;
}

function emit() {
  listeners.forEach((f) => f());
}

export function saveDisplayPrefs(p: DisplayPrefs) {
  raw = { currencies: [...p.currencies], exchanges: [...p.exchanges] };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(raw));
  } catch {

  }
  emit();
}

export function resetDisplayPrefs() {
  saveDisplayPrefs({
    currencies: [...DEFAULT_DISPLAY_CURRENCIES],
    exchanges: [...DEFAULT_DISPLAY_EXCHANGES],
  });
}


export function baseCurrenciesOf(refTable: RefRow[]): string[] {
  const set = new Set<string>(STABLECOINS);
  refTable.forEach((r) => {
    if (r.currency) set.add(r.currency);
  });
  return [...set].sort();
}

export interface DisplayPrefsApi {

  prefs: DisplayPrefs;
  baseCurrencies: string[];
  shownCurrencies: string[];
  shownExchanges: RefRow[];
  save: (p: DisplayPrefs) => void;
  reset: () => void;
}

export function useDisplayPrefs(refTable: RefRow[]): DisplayPrefsApi {
  const [version, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);
  return useMemo(() => {
    const baseCurrencies = baseCurrenciesOf(refTable);
    const stored = loadRaw();
    const c = stored.currencies.filter((x) => baseCurrencies.includes(x));
    const mics = new Set(refTable.map((r) => r.mic));
    const e = stored.exchanges.filter((x) => mics.has(x));
    const currencies = c.length ? c : [...DEFAULT_DISPLAY_CURRENCIES];
    const exchanges = e.length ? e : [...DEFAULT_DISPLAY_EXCHANGES];
    return {
      prefs: { currencies, exchanges },
      baseCurrencies,
      shownCurrencies: currencies,
      shownExchanges: refTable.filter((r) => exchanges.includes(r.mic)),
      save: saveDisplayPrefs,
      reset: resetDisplayPrefs,
    };

  }, [refTable, version]);
}
