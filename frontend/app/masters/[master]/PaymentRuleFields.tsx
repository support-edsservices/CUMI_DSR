// frontend/app/masters/[master]/PaymentRuleFields.tsx  (replace the whole file)
'use client';

import React from 'react';

export type Rule = { type: string; days: string; percentage: string; basis: string; label: string };
export const EMPTY_RULE: Rule = { type: '', days: '', percentage: '', basis: '', label: '' };

const DAY_BASES: Record<string, string> = {
  PI: 'the Proforma Invoice', INVOICE: 'the date of invoice', BL: 'the BL',
  BOE: 'the BOE', DELIVERY: 'the delivery date',
};
const DAY_OPTIONS: [string, string][] = [
  ['PI', 'Proforma Invoice'], ['INVOICE', 'Invoice'], ['BL', 'Bill of Lading'],
  ['BOE', 'BOE'], ['DELIVERY', 'Delivery date'],
];
// label -> what the due date is counted from
const PERCENT_TERMS: Record<string, string> = {
  Advance: 'DELIVERY', 'before delivery': 'DELIVERY', 'Against PI': 'PI',
  'Against Invoice': 'INVOICE', 'Against BL': 'BL', 'Against BOE': 'BOE',
};
const NO_PAYMENT = ['Sample', 'Free Sample', 'Free Replacement', 'No Payment'];

export function termName(r: Rule) {
  if (r.type === 'days') return Number(r.days) > 0 && DAY_BASES[r.basis] ? `${r.days} days from ${DAY_BASES[r.basis]}` : '';
  if (r.type === 'percent') return Number(r.percentage) > 0 && r.label ? `${r.percentage}% ${r.label}` : '';
  if (r.type === 'none') return r.label;
  return r.type === 'twoway' ? '2 Way' : '';
}

export function ruleBody(r: Rule) {
  return {
    basis: r.type === 'none' ? 'NONE' : r.type === 'twoway' ? 'TWOWAY' : r.type === 'percent' ? PERCENT_TERMS[r.label] : r.basis,
    days: r.type === 'days' ? Number(r.days) : null,
    percentage: r.type === 'percent' ? Number(r.percentage) : null,
  };
}

export function ruleFrom(entry: object): Rule {
  const e = entry as { name: string; days?: number | null; percentage?: number | null; basis?: string | null };
  if (!e.basis) return EMPTY_RULE;
  if (e.basis === 'NONE') return { ...EMPTY_RULE, type: 'none', label: NO_PAYMENT.includes(e.name) ? e.name : 'No Payment' };
  if (e.basis === 'TWOWAY') return { ...EMPTY_RULE, type: 'twoway' };
  if (e.days) return { ...EMPTY_RULE, type: 'days', days: String(e.days), basis: e.basis };
  const labels = Object.keys(PERCENT_TERMS);
  const label = labels.find((k) => e.name.endsWith(k)) ?? labels.find((k) => PERCENT_TERMS[k] === e.basis) ?? '';
  return { ...EMPTY_RULE, type: 'percent', percentage: String(e.percentage ?? 100), label };
}

const box: React.CSSProperties = { display: 'block', width: '100%', height: 40, padding: '0 8px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--bg-card)', color: 'var(--text-primary)' };

export default function PaymentRuleFields({ rule, onChange }: { rule: Rule; onChange: (rule: Rule, name: string) => void }) {
  const set = (next: Rule) => onChange(next, termName(next));
  const pick = (title: string, key: 'basis' | 'label', options: [string, string][]) => (
    <label style={{ flex: '0 1 180px' }}>{title}
      <select style={box} required value={rule[key]} onChange={(e) => set({ ...rule, [key]: e.target.value })}>
        <option value="">Select</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );

  return (
    <>
      <label style={{ flex: '0 1 160px' }}>Term type
        {/* changing the type clears the other type's values */}
        <select style={box} required value={rule.type} onChange={(e) => set({ ...EMPTY_RULE, type: e.target.value })}>
          <option value="">Select</option>
          <option value="days">Days</option>
          <option value="percent">Percentage</option>
          <option value="none">No payment</option>
          <option value="twoway">2 Way</option>
        </select>
      </label>
      {rule.type === 'days' && (
        <>
          <label style={{ flex: '0 1 100px' }}>Days
            <input style={box} type="number" min={1} max={730} step={1} required value={rule.days} onChange={(e) => set({ ...rule, days: e.target.value })} />
          </label>
          {pick('Counted from', 'basis', DAY_OPTIONS)}
        </>
      )}
      {rule.type === 'percent' && (
        <>
          <label style={{ flex: '0 1 110px' }}>Percentage %
            <input style={box} type="number" min={0.01} max={100} step="0.01" required value={rule.percentage} onChange={(e) => set({ ...rule, percentage: e.target.value })} />
          </label>
          {pick('Condition', 'label', Object.keys(PERCENT_TERMS).map((k) => [k, k]))}
        </>
      )}
      {rule.type === 'none' && pick('Reason', 'label', NO_PAYMENT.map((k) => [k, k]))}
    </>
  );
}