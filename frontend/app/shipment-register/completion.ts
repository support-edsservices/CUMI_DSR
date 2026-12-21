// File: frontend/app/shipment-register/completion.ts
// Shared "is this section filled in" logic - used by the Lifecycle wheel and the Status Matrix,
// so both agree on what counts as done/partial/missing for a shipment. Keep this the one source.

import {
  BadgePercent, ClipboardCheck, FileText, Landmark, Package, PackageCheck, Receipt, ShieldCheck,
  Ship, ShoppingCart, Ticket, Truck, UserCheck, Workflow,
} from 'lucide-react';
import { TABLES, type Field } from './schema';

export const ICONS: Record<string, typeof Package> = {
  Shipment: Package, PurchaseOrder: ShoppingCart, ProformaInvoice: FileText, CommercialInvoice: Receipt,
  PaymentBank: Workflow, BankDetails: Landmark, LetterOfCredit: ShieldCheck, Transport: Ship, Freight: Truck,
  BillOfEntry: ClipboardCheck, EPCG: BadgePercent, ScripDetails: Ticket, CHAAgent: UserCheck, GRNDocuments: PackageCheck,
};

export type Row = Record<string, any>;
export type Data = Record<string, Row[]>;
export type State = 'done' | 'partial' | 'todo' | 'unused';

// The life of an import, in order
export const PHASES: { title: string; about: string; sections: string[] }[] = [
  { title: 'Order', about: 'Raise the shipment and purchase order', sections: ['Shipment', 'PurchaseOrder', 'ProformaInvoice'] },
  { title: 'Payment', about: 'Invoice, bank payment and letter of credit', sections: ['CommercialInvoice', 'PaymentBank', 'BankDetails', 'LetterOfCredit'] },
  { title: 'Shipping', about: 'Move the goods and record freight', sections: ['Transport', 'Freight'] },
  { title: 'Customs', about: 'Bill of entry, duty benefits and clearing agent', sections: ['BillOfEntry', 'EPCG', 'ScripDetails', 'CHAAgent'] },
  { title: 'Receipt', about: 'Receive the goods and close documents', sections: ['GRNDocuments'] },
];
export const SECTION_ORDER: string[] = PHASES.flatMap((p) => p.sections);
export const OPTIONAL = ['ProformaInvoice', 'LetterOfCredit', 'EPCG', 'ScripDetails'];
export const CHARGES = ['ClearingCharges', 'DeliveryOrderCharges', 'CFS_AAICharges', 'ImportDutyCharges', 'LocalTransportCharges', 'Storage', 'Demurrage', 'Detention'];
export const LABEL: Record<State, string> = { done: 'Complete', partial: 'In progress', todo: 'Not started', unused: 'Not used' };

export const filled = (v: unknown) => v !== null && v !== undefined && v !== '';

// Fields that must be filled before a section counts as complete
export function needed(section: string, fields: Field[], row: Row, mode: string) {
  return fields.filter((f) => {
    if (f.key === 'AttachmentLink' || f.type === 'c') return false;
    if (f.key === 'FTAReceipt' && row.FTAApplicable !== 'YES') return false;
    if (section === 'Transport' && mode === 'Air' && ['BLNo', 'BLDate'].includes(f.key)) return false;
    if (section === 'Transport' && mode === 'Sea' && ['BL_MAWBNo', 'BL_MAWBDate'].includes(f.key)) return false;
    if (f.key === 'ExchangeRate' && row.POCurrency === 'INR') return false;
    return true;
  });
}

export function show(field: Field, v: unknown) {
  if (field.type === 'c') return Number(v) ? 'Yes' : 'No';
  if (!filled(v)) return null;
  if (field.type === 'd') return new Date(`${String(v).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  if (field.type === 'n') return Number(v).toLocaleString('en-IN');
  if (field.type === 'f') return String(v).split('/').pop()?.replace(/^[0-9a-f]{32}_/, '') ?? String(v);
  return String(v);
}

export type SectionResult = {
  table: (typeof TABLES)[number]; rows: Row[]; optional: boolean; state: State;
  count: number; total: number; missing: string[];
};

// One section's state (done/partial/todo/unused) for one shipment's data.
export function analyseSection(name: string, data: Data): SectionResult {
  const table = TABLES.find((t) => t.name === name)!;
  const mode = data.Transport?.[0]?.ShipmentMode ?? '';
  const proforma = (data.PurchaseOrder ?? []).some((r) => Number(r.HasProformaInvoice));
  const rows = data[name] ?? [];
  const optional = OPTIONAL.includes(name) && !(name === 'ProformaInvoice' && proforma);
  let total = 0;
  let count = 0;
  const missing = new Set<string>();
  (rows.length ? rows : [{} as Row]).forEach((row) => needed(name, table.fields, row, mode).forEach((f) => {
    total += 1;
    if (filled(row[f.key])) count += 1;
    else missing.add(f.label);
  }));
  const state: State = !rows.length ? (optional ? 'unused' : 'todo') : count === total ? 'done' : 'partial';
  return { table, rows, optional, state, count, total, missing: Array.from(missing) };
}

// Every section's state for one shipment's data, grouped by phase (used by the Lifecycle wheel).
export function analyse(data: Data) {
  return PHASES.map((phase) => ({ ...phase, items: phase.sections.map((name) => analyseSection(name, data)) }));
}
