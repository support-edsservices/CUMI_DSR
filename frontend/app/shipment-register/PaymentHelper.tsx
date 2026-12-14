'use client';

import React from 'react';
import type { Row } from './schema';

export default function PaymentHelper({ row, onTerm }: { row: Row; onTerm: (term: string) => void }) {
  const m = /^(\d+) days from (.+)$/i.exec(row.PaymentTerms ?? '');
  const days = m?.[1] ?? '';
  const base = m?.[2] ?? 'Bill of Lading';
  const rate = Number(row.ExchangeRate) || (row.POCurrency === 'INR' ? 1 : 0);
  const value = Number(row.TotalPOValue) * rate;
  const set = (d: string, b: string) => onTerm(d ? `${d} days from ${b}` : '');

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginTop: 8 }}>
      <label>Credit days <input type="number" min={1} value={days} onChange={(e) => set(e.target.value, base)} style={{ width: 80 }} /></label>
      <label>counted from{' '}
        <select value={base} onChange={(e) => set(days || '30', e.target.value)}>
          {['Bill of Lading', 'Invoice', 'BOE'].map((b) => <option key={b}>{b}</option>)}
        </select>
      </label>
      <b>{value ? `Value: ₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : 'Enter value and rate to see ₹'}</b>
    </div>
  );
}
