// File: frontend/app/shipment-register/paymentDue.ts
// Mirrors backend/utils/payment_terms.py so the entry form, the details page and the
// dashboard/alerts all agree on what a Payment Term's due date is. Keep the two in sync.

export type DueCategory = 'BEFORE_DELIVERY' | 'AGAINST_PI' | 'AGAINST_INVOICE' | 'NET_DAYS' | 'NO_PAYMENT' | 'TWO_WAY' | 'REVIEW';

export const DUE_CATEGORY_LABELS: Record<DueCategory, string> = {
  BEFORE_DELIVERY: 'Clear before delivery date',
  AGAINST_PI: 'Pay by proforma invoice date',
  AGAINST_INVOICE: 'Pay by invoice date',
  NET_DAYS: 'Pay within days',
  NO_PAYMENT: 'No payment needed',
  TWO_WAY: '2 Way',
  REVIEW: 'Term not recognised',
};

type Base = 'DELIVERY' | 'PI' | 'INVOICE' | 'BL' | 'BOE' | null;
export type DueRule = { category: DueCategory; days: number | null; base: Base };
export type MasterTermRule = { basis?: string | null; days?: number | null };
export type DueDates = { delivery?: string | null; pi?: string | null; invoice?: string | null; bl?: string | null; boe?: string | null };

// Read the term text when no master rule applies (fallback, same regex as the backend).
export function classifyTerm(term: string | null | undefined): DueRule {
  const t = (term ?? '').toLowerCase().trim().replace(/\s+/g, ' ');
  if (/sample|free replacement|no payment/.test(t)) return { category: 'NO_PAYMENT', days: null, base: null };
  if (/\b2 ?(way|pay)\b/.test(t)) return { category: 'TWO_WAY', days: null, base: null };
  const m = /(\d+)\s*days?\b/.exec(t);
  if (m) {
    const days = Number(m[1]);
    const bases: [Base, RegExp][] = [
      ['BL', /lading|\bb\/?l\b|awb/],
      ['BOE', /\bboe\b|bill of entry/],
      ['PI', /\bpi\b|pro ?forma|performa/],
      ['INVOICE', /invoice/],
      ['DELIVERY', /deliver|dispatch/],
    ];
    for (const [base, re] of bases) if (re.test(t)) return { category: 'NET_DAYS', days, base };
    return { category: 'REVIEW', days: null, base: null };
  }
  if (/\bpi\b|pro ?forma|performa/.test(t)) return { category: 'AGAINST_PI', days: null, base: null };
  if (/advance|before (delivery|dispatch)/.test(t)) return { category: 'BEFORE_DELIVERY', days: null, base: null };
  if (t.includes('against invoice')) return { category: 'AGAINST_INVOICE', days: null, base: null };
  return { category: 'REVIEW', days: null, base: null };
}

// Use the rule saved on the Payment Terms master entry; fall back to reading the text.
export function ruleFromMaster(master: MasterTermRule | undefined, term: string | null | undefined): DueRule {
  const basis = master?.basis;
  if (!basis) return classifyTerm(term);
  if (basis === 'TWOWAY') return { category: 'TWO_WAY', days: null, base: null };
  if (basis === 'NONE') return { category: 'NO_PAYMENT', days: null, base: null };
  const days = master?.days || 0;
  if (days || basis === 'BL' || basis === 'BOE') return { category: 'NET_DAYS', days, base: basis as Base };
  const mapped: Partial<Record<string, DueCategory>> = { DELIVERY: 'BEFORE_DELIVERY', PI: 'AGAINST_PI', INVOICE: 'AGAINST_INVOICE' };
  return { category: mapped[basis] ?? 'REVIEW', days: null, base: null };
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function computeDueDate(rule: DueRule, dates: DueDates): string | null {
  if (rule.category === 'NET_DAYS') {
    const byBase: Partial<Record<NonNullable<Base>, string | null | undefined>> = {
      DELIVERY: dates.delivery, PI: dates.pi, BL: dates.bl, INVOICE: dates.invoice, BOE: dates.boe,
    };
    const start = rule.base ? byBase[rule.base] : null;
    return start && rule.days != null ? addDays(start, rule.days) : null;
  }
  const direct: Partial<Record<DueCategory, string | null | undefined>> = {
    BEFORE_DELIVERY: dates.delivery, AGAINST_PI: dates.pi, AGAINST_INVOICE: dates.invoice,
  };
  return direct[rule.category] ?? null;
}
