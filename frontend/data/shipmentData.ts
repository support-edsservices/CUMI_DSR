/* ─────────────────────────────────────────────────────────────────────────────
   shipmentData.ts – Date/label helpers for the shipment notification modal.
   Used by components/ShipmentDetailModal.tsx and components/Topbar.tsx.
───────────────────────────────────────────────────────────────────────────── */

import { ShipmentMode } from '../types/shipment';

/** Formats ISO string (YYYY-MM-DD) or Date object into DD/MM/YYYY */
export function formatDMY(d: string | Date | undefined | null): string {
  if (!d) return '';
  if (typeof d === 'string') {
    if (d.includes('_')) {
      return d.split('_').map((part) => part ? formatDMY(part) : '?').join('_');
    }
    // If it's already an ISO string YYYY-MM-DD
    const parts = d.split('T')[0].split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
  }
  const date = typeof d === 'string' ? new Date(d) : d;
  if (isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

/** Formats Date object into YYYY-MM-DD string */
function toISODate(d: Date | string | undefined | null): string {
  if (!d) return '';
  if (typeof d === 'string') return d.split('T')[0];
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Adds N days to an ISO date string (YYYY-MM-DD) and returns new YYYY-MM-DD */
function addDaysToISO(isoDate: string | undefined | null, days: number): string | null {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Returns the display label for Mode of Shipment */
export function getModeLabel(s: { modeOfShipment: ShipmentMode; otherModeDetail?: string }): string {
  return s.modeOfShipment;
}

type PaymentDateBasis = 'BL Date' | 'Invoice Date' | 'PO Date' | 'Proforma Invoice Date';

function getPaymentTermRule(terms?: string): { days: number; from: PaymentDateBasis } | null {
  const proformaDays = terms?.match(
    /\b(\d+)\s*days?\s+(?:from|after)\s+(?:the\s+)?(?:pro\s*forma|per\s*forma)\s+invoice\b/i,
  );
  if (proformaDays) {
    return { days: Number(proformaDays[1]), from: 'Proforma Invoice Date' };
  }
  if (/\b(?:pro\s*forma|per\s*forma)\s+invoice\b/i.test(terms ?? '')) {
    return { days: 0, from: 'Proforma Invoice Date' };
  }

  const match = terms?.match(/\b(\d+)\s*days?\s+from\s+(?:the\s+)?(?:(?:date\s+of\s+)?(invoice)|(bill\s+of\s+lading|bl)|(po))\b/i);
  if (!match) return null;
  const days = Number(match[1]);
  if (!Number.isInteger(days) || days <= 0) return null;
  const dateBasis = match[2]?.toLowerCase();
  const from = dateBasis
    ? 'Invoice Date'
    : match[3]
      ? 'BL Date'
      : 'PO Date';
  return { days, from };
}

/**
 * Returns the base ISO date string used for credit-day calculations.
 */
function getPaymentBaseISO(s: {
  creditDaysFrom?: string | null;
  paymentTerms?: string;
  invoiceDate?: string;
  proformaInvoiceDate?: string;
  blDate?: string;
  poDate?: string;
}): string {
  const creditDaysFrom = s.creditDaysFrom ?? getPaymentTermRule(s.paymentTerms)?.from;
  if (!creditDaysFrom) return '';
  if (creditDaysFrom === 'Invoice Date') return s.invoiceDate?.split('_')[0] || '';
  if (creditDaysFrom === 'Proforma Invoice Date') return s.proformaInvoiceDate?.split('_')[0] || '';
  if (creditDaysFrom === 'BL Date') return s.blDate?.split('_')[0] || '';
  if (creditDaysFrom === 'PO Date') return s.poDate?.split('_')[0] || '';
  return '';
}

/**
 * Calculates the payment due date as a Date object.
 * If paymentType is 'LC', there is no credit-day calculation (returns null).
 * If creditDays and creditDaysFrom are set, computes: baseDate + creditDays.
 * Date-based payment-term presets are also calculated from their named date.
 * Supports backward-compatibility for legacy records if present.
 */
export function getPaymentDueDate(s: any): Date | null {
  if (!s) return null;

  // New schema: paymentType 'LC' has no due date
  if (s.paymentType === 'LC') return null;

  // Day-based payment terms:
  if (s.creditDays != null && s.creditDaysFrom) {
    const baseISO = getPaymentBaseISO(s);
    if (!baseISO) return null;
    const dueISO = addDaysToISO(baseISO, Number(s.creditDays));
    return dueISO ? new Date(dueISO) : null;
  }

  const termRule = getPaymentTermRule(s.paymentTerms);
  if (termRule) {
    const baseISO = getPaymentBaseISO({ ...s, creditDaysFrom: termRule.from });
    const dueISO = baseISO ? addDaysToISO(baseISO, termRule.days) : null;
    return dueISO ? new Date(dueISO) : null;
  }

  // Legacy fallback if old paymentTerms property exists
  if (typeof s.paymentTerms === 'string') {
    if (s.paymentTerms === '60 Days from BL' && s.blDate) {
      return new Date(addDaysToISO(s.blDate, 60) || '');
    }
    if (s.paymentTerms === '60 Days from Invoice' && s.invoiceDate) {
      return new Date(addDaysToISO(s.invoiceDate, 60) || '');
    }
  }

  return null;
}

/** Returns a clean user-facing label for the payment terms */
export function getPaymentTermsLabel(s: any): string {
  if (typeof s.paymentTerms === 'string' && s.paymentTerms.trim()) {
    return s.paymentTerms;
  }
  if (s.paymentType === 'LC') {
    return 'LC (Letter of Credit)';
  }
  if (s.creditDays != null && s.creditDaysFrom) {
    return `${s.creditDays} days from ${s.creditDaysFrom}`;
  }
  if (typeof s.paymentTerms === 'string') {
    return s.paymentTerms;
  }
  return 'Standard Payment';
}
