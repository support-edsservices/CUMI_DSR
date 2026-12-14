'use client';

import React from 'react';

export type Rule = { percentage: string; days: string; basis: string };
export const EMPTY_RULE: Rule = { percentage: '100', days: '0', basis: '' };

const BASES: Record<string, string> = {
  DELIVERY: 'Delivery date', PI: 'Proforma Invoice', INVOICE: 'Invoice',
  BL: 'Bill of Lading', BOE: 'BOE', NONE: 'No payment',
};

function termName({ percentage, days, basis }: Rule) {
  if (basis === 'NONE') return 'No Payment';
  if (!basis) return '';
  if (Number(days) > 0) return `${percentage}% - ${days} days from ${BASES[basis]}`;
  return `${percentage}% ${basis === 'DELIVERY' ? 'before' : 'against'} ${BASES[basis]}`;
}

const box: React.CSSProperties = { display: 'block', width: '100%', height: 40, padding: '0 8px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--bg-card)', color: 'var(--text-primary)' };

export default function PaymentRuleFields({ rule, onChange }: { rule: Rule; onChange: (rule: Rule, name: string) => void }) {
  const set = (patch: Partial<Rule>) => {
    const next = { ...rule, ...patch };
    onChange(next, termName(next));
  };
  const off = rule.basis === 'NONE';
  return (
    <>
      <label style={{ flex: '0 1 110px' }}>Percentage %
        <input style={box} type="number" min={0.01} max={100} step="0.01" required={!off} disabled={off} value={rule.percentage} onChange={(e) => set({ percentage: e.target.value })} />
      </label>
      <label style={{ flex: '0 1 100px' }}>Days
        <input style={box} type="number" min={0} max={730} disabled={off} value={rule.days} onChange={(e) => set({ days: e.target.value })} />
      </label>
      <label style={{ flex: '0 1 190px' }}>Counted from
        <select style={box} required value={rule.basis} onChange={(e) => set({ basis: e.target.value })}>
          <option value="">Select</option>
          {Object.entries(BASES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
    </>
  );
}
