'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';

export interface CurrencyRateEntry {
  id: number;
  name: string;
  rate_inr: number;
  is_active: boolean;
}

const SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CNY: '¥',
  AED: 'AED ',
  SGD: 'S$',
  CHF: 'CHF ',
  AUD: 'A$',
};

export function currencySymbol(code: string): string {
  const upper = (code || 'INR').toUpperCase();
  return SYMBOLS[upper] ?? `${upper} `;
}

interface CurrencyContextValue {
  currency: string;
  setCurrency: (code: string) => void;
  currencies: CurrencyRateEntry[];
  rateFor: (code?: string) => number;
  symbol: string;
  convertFromINR: (amountINR: number, targetCode?: string) => number;
  formatCompact: (amountINR: number, targetCode?: string) => string;
  formatFull: (amountINR: number, decimals?: number, targetCode?: string) => string;
  refreshCurrencies: () => Promise<void>;
}

const DEFAULT_CURRENCIES: CurrencyRateEntry[] = [
  { id: 0, name: 'INR', rate_inr: 1, is_active: true },
];

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: 'INR',
  setCurrency: () => {},
  currencies: DEFAULT_CURRENCIES,
  rateFor: () => 1,
  symbol: '₹',
  convertFromINR: (n) => n,
  formatCompact: (n) => `₹${Math.round(n).toLocaleString('en-IN')}`,
  formatFull: (n) => `₹${Math.round(n).toLocaleString('en-IN')}`,
  refreshCurrencies: async () => {},
});

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const { accessToken, fetchWithAuth } = useAuth();
  const [currency, setCurrencyState] = useState<string>('INR');
  const [currencies, setCurrencies] = useState<CurrencyRateEntry[]>(DEFAULT_CURRENCIES);

  const refreshCurrencies = useCallback(async () => {
    if (!accessToken) return;
    try {
      const res = await fetchWithAuth(`${BASE_URL}/api/masters/currencies?active_only=true`);
      if (!res.ok) return;
      const rows = (await res.json()) as CurrencyRateEntry[];
      if (Array.isArray(rows) && rows.length > 0) {
        const normalized = rows.map((r) => ({
          ...r,
          name: String(r.name).toUpperCase(),
          rate_inr: String(r.name).toUpperCase() === 'INR' ? 1 : (Number(r.rate_inr) > 0 ? Number(r.rate_inr) : 1),
        }));
        if (!normalized.some((r) => r.name === 'INR')) {
          normalized.unshift({ id: 0, name: 'INR', rate_inr: 1, is_active: true });
        }
        setCurrencies(normalized);
      }
    } catch {
      // Keep existing currencies if offline or unauthenticated
    }
  }, [accessToken, fetchWithAuth]);

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('em-currency') : null;
    if (saved) setCurrencyState(saved.toUpperCase());
  }, []);

  useEffect(() => {
    void refreshCurrencies();
  }, [refreshCurrencies]);

  const setCurrency = useCallback((code: string) => {
    const next = (code || 'INR').toUpperCase();
    setCurrencyState(next);
    try {
      localStorage.setItem('em-currency', next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const rateMap = useMemo(() => {
    const map = new Map<string, number>();
    map.set('INR', 1);
    for (const c of currencies) {
      map.set(c.name.toUpperCase(), c.name.toUpperCase() === 'INR' ? 1 : (c.rate_inr > 0 ? c.rate_inr : 1));
    }
    return map;
  }, [currencies]);

  const rateFor = useCallback(
    (code?: string) => {
      const upper = (code || currency || 'INR').toUpperCase();
      if (upper === 'INR') return 1;
      return rateMap.get(upper) ?? 1;
    },
    [currency, rateMap],
  );

  const convertFromINR = useCallback(
    (amountINR: number, targetCode?: string) => {
      const code = (targetCode || currency || 'INR').toUpperCase();
      if (code === 'INR') return amountINR;
      const r = rateFor(code);
      return r > 0 ? amountINR / r : amountINR;
    },
    [currency, rateFor],
  );

  const formatCompact = useCallback(
    (amountINR: number, targetCode?: string) => {
      const code = (targetCode || currency || 'INR').toUpperCase();
      const val = convertFromINR(amountINR, code);
      const sym = currencySymbol(code);
      if (code === 'INR') {
        const s = val >= 1e7
          ? `${(val / 1e7).toFixed(1)}Cr`
          : val >= 1e5
            ? `${(val / 1e5).toFixed(1)}L`
            : val >= 1e3
              ? `${(val / 1e3).toFixed(1)}K`
              : `${Math.round(val)}`;
        return `${sym}${s}`;
      }
      const s = val >= 1e6
        ? `${(val / 1e6).toFixed(1)}M`
        : val >= 1e3
          ? `${(val / 1e3).toFixed(1)}K`
          : `${val >= 100 ? Math.round(val) : val.toFixed(1).replace(/\.0$/, '')}`;
      return `${sym}${s}`;
    },
    [currency, convertFromINR],
  );

  const formatFull = useCallback(
    (amountINR: number, decimals = 0, targetCode?: string) => {
      const code = (targetCode || currency || 'INR').toUpperCase();
      const val = convertFromINR(amountINR, code);
      const sym = currencySymbol(code);
      const locale = code === 'INR' ? 'en-IN' : 'en-US';
      return `${sym}${val.toLocaleString(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}`;
    },
    [currency, convertFromINR],
  );

  const symbol = currencySymbol(currency);

  return (
    <CurrencyContext.Provider
      value={{
        currency,
        setCurrency,
        currencies,
        rateFor,
        symbol,
        convertFromINR,
        formatCompact,
        formatFull,
        refreshCurrencies,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export const useCurrency = () => useContext(CurrencyContext);
