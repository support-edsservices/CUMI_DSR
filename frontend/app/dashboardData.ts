// Feeds the dashboard from /api/tracking in the shape the screens already use.
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import { getFinancialYearRange } from '@/data/financialYear';

export const PAYMENT_STATUSES = ['PAID', 'NOT PAID', 'ADVANCE', '2 WAY', 'PARTIAL', 'SR DATE', 'NO PAYMENT'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type MaterialStatus = 'Pending Shipment' | 'In Transit' | 'At Port' | 'Customs Clearance' | 'Arrived';

export type Shipment = {
  id: string; supplier: string; country: string; material: string; materialId: string; cha: string;
  poNo: string; poDate: string; invoiceNo: string; invoiceDate: string;
  proformaInvoiceNo: string; proformaInvoiceDate: string; blNo: string; blDate: string;
  modeOfShipment: string; otherModeDetail?: string; portOfLoading: string; portOfLanding: string;
  etd: string; eta: string; arrivedDate?: string; boeNo: string; boeDate: string;
  warehouseName?: string; bankReferenceNo: string; leadTime: number | string; docsFolderPath?: string; link?: string;
  paymentStatus: PaymentStatus; materialStatus: MaterialStatus;
  paymentTerms: string; dueDate: string; overdue: boolean; valueINR: number;
};

type Item = Record<string, any>;
const API = `${BASE_URL}/api/tracking`;
const unpaid = (i: Item) => i.payment === 'PENDING' || i.payment === 'OVERDUE';

function statusOf(i: Item): PaymentStatus {
  if (i.payment === 'NOT_REQUIRED') return 'NO PAYMENT';
  const raw = String(i.paymentStatus ?? '').toUpperCase() as PaymentStatus;
  if (i.payment === 'PAID') return 'PAID';
  return ['ADVANCE', '2 WAY', 'PARTIAL', 'SR DATE'].includes(raw) ? raw : 'NOT PAID';
}

const calcLead = (eta?: string | null, poDate?: string | null) =>
  eta && poDate ? Math.round((Date.parse(eta) - Date.parse(poDate)) / 864e5) : '-';

function itemToShipment(i: Item): Shipment {
  return {
    id: String(i.shipmentNo ?? ''),
    supplier: String(i.supplier ?? ''),
    country: String(i.country ?? ''),
    material: String(i.material ?? ''),
    materialId: String(i.materialId ?? ''),
    cha: String(i.cha ?? ''),
    poNo: String(i.poNumber ?? ''),
    poDate: String(i.poDate ?? ''),
    invoiceNo: String(i.invoiceNo ?? ''),
    invoiceDate: String(i.invoiceDate ?? ''),
    proformaInvoiceNo: String(i.proformaInvoiceNo ?? ''),
    proformaInvoiceDate: String(i.proformaInvoiceDate ?? ''),
    blNo: String(i.blNo ?? ''),
    blDate: String(i.blDate ?? ''),
    modeOfShipment: String(i.modeOfShipment ?? ''),
    portOfLoading: String(i.portOfLoading ?? ''),
    portOfLanding: String(i.portOfLanding ?? ''),
    etd: String(i.etd ?? ''),
    eta: String(i.eta ?? ''),
    boeNo: String(i.boeNo ?? ''),
    boeDate: String(i.boeDate ?? ''),
    bankReferenceNo: String(i.bankReferenceNo ?? ''),
    leadTime: calcLead(i.eta, i.poDate),
    paymentStatus: statusOf(i),
    materialStatus: (i.status || 'Pending Shipment') as MaterialStatus,
    paymentTerms: String(i.term ?? ''),
    dueDate: String(i.dueDate ?? ''),
    overdue: i.payment === 'OVERDUE',
    valueINR: unpaid(i) ? (i.valueINR ?? 0) : 0,
  };
}

// The API sends one item per PO; the dashboard counts one row per shipment.
function toShipments(items: Item[]): Shipment[] {
  const groups = new Map<string, Item[]>();
  items.forEach((i) => groups.set(i.shipmentNo, [...(groups.get(i.shipmentNo) ?? []), i]));
  return Array.from(groups, ([id, list]) => {
    // the unpaid PO with the earliest due date drives payment status and due date
    const rank = (i: Item) => `${unpaid(i) ? 0 : 1}${i.dueDate ?? '9999'}`;
    const main = [...list].sort((a, b) => rank(a).localeCompare(rank(b)))[0];
    const join = (k: string) => Array.from(new Set(list.map((i) => i[k]).filter(Boolean))).join(', ');
    const text = (k: string) => String(main[k] ?? '');
    return {
      id, supplier: text('supplier'), country: text('country'), material: text('material'),
      materialId: text('materialId'), cha: join('cha'), poNo: join('poNumber'), poDate: text('poDate'),
      invoiceNo: join('invoiceNo'), invoiceDate: text('invoiceDate'),
      proformaInvoiceNo: join('proformaInvoiceNo'), proformaInvoiceDate: text('proformaInvoiceDate'),
      blNo: join('blNo'), blDate: text('blDate'), modeOfShipment: text('modeOfShipment'),
      portOfLoading: text('portOfLoading'), portOfLanding: text('portOfLanding'),
      etd: text('etd'), eta: text('eta'), boeNo: join('boeNo'), boeDate: text('boeDate'),
      bankReferenceNo: join('bankReferenceNo'), leadTime: calcLead(main.eta, main.poDate),
      paymentStatus: statusOf(main), materialStatus: (main.status || 'Pending Shipment') as MaterialStatus,
      paymentTerms: join('term'), dueDate: text('dueDate'), overdue: list.some((i) => i.payment === 'OVERDUE'),
      valueINR: list.filter(unpaid).reduce((n, i) => n + (i.valueINR ?? 0), 0),
    };
  });
}

export function useShipments() {
  const { fetchWithAuth } = useAuth();
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [poPayments, setPoPayments] = useState<Shipment[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetchWithAuth(API);
      if (!res.ok) throw new Error(`server returned ${res.status}`);
      const data = await res.json();
      const items: Item[] = data.items ?? [];
      setShipments(toShipments(items));
      setPoPayments(items.map(itemToShipment));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'request failed');
    } finally {
      setReady(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void load(); }, [load]);

  return { shipments, poPayments, ready, error };
}

/* helpers the dashboard calls */
const toDate = (v: string | Date | null | undefined) => {
  if (!v) return null;
  if (v instanceof Date) return v;
  const [y, m, d] = v.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const formatDMY = (v: string | Date | null | undefined) => toDate(v)?.toLocaleDateString('en-GB') ?? '';
export const hasPoDate = (v?: string) => !!v;
export const poDateMatchesRange = (v: string, from: string, to: string) => (!from || v >= from) && (!to || v <= to);
export function getDefaultPoDateRange(_period: 'year') {
  const fy: any = getFinancialYearRange();
  return { startDate: fy.startDate as string, endDate: fy.endDate as string };
}
export const getPaymentDueDate = (s: Shipment) => toDate(s.dueDate);
export function getDaysUntilDue(s: Shipment) {
  const due = toDate(s.dueDate);
  return due ? Math.round((due.getTime() - new Date().setHours(0, 0, 0, 0)) / 864e5) : null;
}
export const getPaymentPeriod = (s: Shipment) => s.dueDate.slice(0, 7);
export const getPaymentTermsLabel = (s: Shipment) => s.paymentTerms || '-';
export const isPaymentCalendarEligible = (s: Shipment) => s.paymentStatus !== 'NO PAYMENT';
export const isPaymentOverdue = (s: Shipment) => s.overdue;
