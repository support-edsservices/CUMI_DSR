// File: frontend/app/shipment-register/history/page.tsx
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Eye, Pencil, Plus, Search, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCurrency } from '@/context/CurrencyContext';
import { BASE_URL } from '@/data/ENUM';
import ShipmentWizard from '../ShipmentWizard';
import { MODE_ICONS, STATUSES } from '../Tracker';

type Item = Record<string, string | number | null>;
const API = `${BASE_URL}/api/register`;
const dmy = (v: unknown) => String(v ?? '').replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1');
const val = (it: Item, k: string) => dmy(it[k]) || '-';

// [group, label, key] - one column per field; same group collapses into one header cell.
const COLUMNS: [string, string, string][] = [
  ['Shipment', 'Shipment no', 'ShipmentNo'],
  ['Shipment', 'Category', 'Category'],
  ['Shipment', 'Division', 'Div'],
  ['Shipment', 'Material', 'Material'],
  ['Shipment', 'Status', 'Status'],

  ['Purchase Order', 'Vendor code', 'VendorCode'],
  ['Purchase Order', 'Vendor name', 'VendorName'],
  ['Purchase Order', 'Country of origin', 'Country'],
  ['Purchase Order', 'PO no', 'PONumbers'],
  ['Purchase Order', 'PO date', 'PODates'],
  ['Purchase Order', 'PO value', 'POValues'],
  ['Purchase Order', 'PO currency', 'POCurrencies'],
  ['Purchase Order', 'Inco terms', 'IncoTerms'],
  ['Purchase Order', 'Payment terms', 'PaymentTerms'],
  ['Purchase Order', 'Payment status', 'PaymentStatuses'],
  ['Purchase Order', 'ETD', 'ETDs'],
  ['Purchase Order', 'ETA', 'ETAs'],

  ['Proforma Invoice', 'PI no', 'ProformaInvoiceNos'],
  ['Proforma Invoice', 'PI date', 'ProformaInvoiceDates'],

  ['Commercial Invoice & Payment Due', 'Invoice no', 'InvoiceNos'],
  ['Commercial Invoice & Payment Due', 'Invoice date', 'InvoiceDates'],
  ['Commercial Invoice & Payment Due', 'Invoice value', 'InvoiceValues'],
  ['Commercial Invoice & Payment Due', 'Due date', 'DueDate'],
  ['Commercial Invoice & Payment Due', 'Due days', 'DueDaysList'],

  ['Transport', 'Mode', 'ShipmentMode'],
  ['Transport', 'Freight forwarder', 'FreightForwarderName'],
  ['Transport', 'Vessel / flight', 'VesselFlightName'],
  ['Transport', 'Port of dispatch', 'PortOfDispatch'],
  ['Transport', 'Port of delivery', 'PortOfDelivery'],
  ['Transport', 'BL / MAWB no', 'BLNos'],
  ['Transport', 'BL / MAWB date', 'BLDates'],

  ['Bill of Entry', 'BOE no', 'BOENos'],
  ['Bill of Entry', 'BOE date', 'BOEDates'],
  ['Bill of Entry', 'Duty type', 'DutyTypes'],
  ['Bill of Entry', 'Duty value', 'DutyValues'],
  ['Bill of Entry', 'Duty paid date', 'DutyPaidDates'],

  ['CHA Agent', 'CHA name', 'CHAName'],
  ['CHA Agent', 'Total charges', 'CHATotalCharges'],

  ['Bank Details', 'Remittance no', 'RemittanceNos'],
  ['Bank Details', 'Remittance date', 'RemittanceDates'],
  ['Bank Details', 'Remittance value', 'RemittanceValues'],

  ['GRN & Documents', 'GRN no', 'GRNNumbers'],
  ['GRN & Documents', 'GRN date', 'GRNDates'],
  ['GRN & Documents', 'Cargo clearance date', 'CargoClearanceDates'],

  ['LC', 'LC request date', 'LCRequestDates'],
  ['LC', 'LC release date', 'LCReleaseDates'],

  ['Freight', 'Import freight charges', 'FreightCharges'],
  ['EPCG', 'EPCG no', 'EPCGNos'],
  ['Scrip Details', 'Scrip no', 'ScripNos'],

  ['Value', 'Value (₹)', 'ValueINR'],
];

// Consecutive columns that share a group become one spanning header cell.
const GROUPS: { group: string; span: number }[] = COLUMNS.reduce<{ group: string; span: number }[]>((acc, [group]) => {
  const last = acc[acc.length - 1];
  if (last && last.group === group) last.span += 1;
  else acc.push({ group, span: 1 });
  return acc;
}, []);

const has = (it: Item, keys: string[], q: string) =>
  !q || keys.some((k) => dmy(it[k]).toLowerCase().includes(q.trim().toLowerCase()));

export default function ShipmentHistoryPage() {
  const { fetchWithAuth } = useAuth();
  const { symbol, formatFull } = useCurrency();
  const [items, setItems] = useState<Item[]>([]);
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<string[]>([]);
  const [mode, setMode] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [viewing, setViewing] = useState<Item | null>(null);

  const tableBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fit = () => {
      const el = tableBox.current;
      if (el) {
        el.style.maxHeight = `${Math.max(240, window.innerHeight - el.getBoundingClientRect().top - window.scrollY - 20)}px`;
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetchWithAuth(API);
      if (!res.ok) throw new Error();
      setItems(await res.json());
      setState('ready');
    } catch {
      setState('error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!viewing) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setViewing(null);
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [viewing]);

  const found = items.filter(
    (it) =>
      has(it, Object.keys(it), search) &&
      COLUMNS.every(([, , key], i) => has(it, [key], filters[i] ?? '')) &&
      (!mode || String(it.ShipmentMode ?? '').split(', ').includes(mode)) &&
      (!status || it.Status === status) &&
      (!from || String(it.FirstPODate ?? '') >= from) &&
      (!to || (!!it.FirstPODate && String(it.FirstPODate) <= to))
  );

  const editHref = (no: string) => `/shipment-register/entry?no=${encodeURIComponent(no)}`;

  const cell = (it: Item, key: string) => {
    if (key === 'ShipmentNo') {
      return (
        <button type="button" className="sh-id" onClick={() => setViewing(it)}>
          {it.ShipmentNo}
        </button>
      );
    }
    if (key === 'Status') return <span className="sh-status">{val(it, key)}</span>;
    if (key === 'ShipmentMode') {
      const Icon = MODE_ICONS[String(it.ShipmentMode ?? '').split(', ')[0] as keyof typeof MODE_ICONS];
      return (
        <span className="sh-mode">
          {Icon && <Icon size={15} />} {val(it, key)}
        </span>
      );
    }
    if (key === 'ValueINR') {
      return it.ValueINR != null && it.ValueINR !== '' ? formatFull(Number(it.ValueINR), 2) : '-';
    }
    return val(it, key);
  };

  return (
    <main className="sh">
      <style>{CSS}</style>
      <div className="sh-row sh-header">
        <h1>Shipment history</h1>
        <Link className="sh-btn sh-btn-primary" href="/shipment-register/entry">
          <Plus size={16} /> New shipment
        </Link>
      </div>

      <div className="sh-row sh-filters">
        <label className="sh-search">
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier, PO, invoice, BL"
          />
        </label>
        <label className="sh-date-label">
          PO date from <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="sh-date-label">
          to <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <select aria-label="Mode" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="">All modes</option>
          {Object.keys(MODE_ICONS).map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>

      <div className="sh-count">
        <b>Shipment register and records ({found.length} matching)</b>
      </div>

      <div className="sh-scroll" ref={tableBox}>
        <table>
          <thead>
            <tr className="sh-group-row">
              {GROUPS.map(({ group, span }, i) => (
                <th key={`${group}-${i}`} colSpan={span}>{group}</th>
              ))}
              <th rowSpan={2} className="sh-pin-right">Actions</th>
            </tr>
            <tr>
              {COLUMNS.map(([, label, key], i) => (
                <th key={key} className={key === 'ShipmentNo' ? 'sh-pin-left' : undefined}>
                  <span className="sh-th-label">{key === 'ValueINR' ? `Value (${symbol.trim()})` : label}</span>
                  <input
                    aria-label={`Filter ${label}`}
                    placeholder="Filter…"
                    value={filters[i] ?? ''}
                    onChange={(e) =>
                      setFilters((f) => {
                        const next = [...f];
                        next[i] = e.target.value;
                        return next;
                      })
                    }
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {found.map((it) => (
              <tr key={String(it.ShipmentNo)}>
                {COLUMNS.map(([, , key]) => (
                  <td key={key} className={key === 'ShipmentNo' ? 'sh-pin-left' : undefined}>{cell(it, key)}</td>
                ))}
                <td className="sh-pin-right">
                  <div className="sh-actions">
                    <button type="button" className="sh-btn" onClick={() => setViewing(it)}>
                      <Eye size={15} /> View
                    </button>
                    <Link className="sh-btn" aria-label="Edit" href={editHref(String(it.ShipmentNo))}>
                      <Pencil size={15} />
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
            {!found.length && (
              <tr>
                <td colSpan={COLUMNS.length + 1} className="sh-empty">
                  {state === 'loading'
                    ? 'Loading shipments…'
                    : state === 'error'
                      ? 'Could not load shipments. Check that the backend is running and reload.'
                      : items.length
                        ? 'No shipment matches these filters.'
                        : 'No shipments yet. Add one with New shipment.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {viewing &&
        createPortal(
          <div className="sh sh-back" onClick={() => setViewing(null)}>
            <style>{CSS}</style>
            <aside
              className="sh-drawer"
              role="dialog"
              aria-modal="true"
              aria-label={`Shipment ${viewing.ShipmentNo}`}
              onClick={(e) => e.stopPropagation()}
            >
              <header className="sh-row">
                <div>
                  <h2>
                    {viewing.VendorName ?? 'Shipment'} <span className="sh-badge">{viewing.ShipmentNo}</span>
                  </h2>
                  <small>
                    {val(viewing, 'Category')} • {val(viewing, 'ShipmentMode')}
                  </small>
                </div>
                <div className="sh-actions">
                  <Link className="sh-btn" href={editHref(String(viewing.ShipmentNo))}>
                    <Pencil size={15} /> Edit
                  </Link>
                  <button type="button" className="sh-btn" aria-label="Close" onClick={() => setViewing(null)}>
                    <X size={17} />
                  </button>
                </div>
              </header>
              <div className="sh-body">
                <ShipmentWizard key={String(viewing.ShipmentNo)} shipmentNo={String(viewing.ShipmentNo)} readOnly />
              </div>
            </aside>
          </div>,
          document.body
        )}
    </main>
  );
}
const CSS = `
.sh {
  --ln: var(--border, #e2e8f0);
  --ac: var(--accent-blue, #2563eb);
  --bg: var(--bg-card, #ffffff);
  --bg-row-alt: var(--bg-primary, #f6f9fc);

  /* Light mode header styling */
  --th-bg: linear-gradient(180deg, #dbe7f8 0%, #e6eefb 100%);
  --th-bg-solid: #e1ebfa;
  --th-text: #1e3a8a;
  --th-accent: rgba(37, 99, 235, 0.35);
  --th-input-bg: #ffffff;

  width: 100%;
  box-sizing: border-box;
  padding: 16px;
  font-family: var(--font-family, inherit);
  font-size: var(--font-size-body, 14px);
  color: var(--text-primary, #0f172a);
}

/* Dark mode header styling */
[data-theme="dark"] .sh {
  --bg-row-alt: #161d2b;
  --th-bg: linear-gradient(180deg, #243047 0%, #1b2436 100%);
  --th-bg-solid: #202b40;
  --th-text: #93c5fd;
  --th-accent: rgba(59, 130, 246, 0.45);
  --th-input-bg: #131926;
}

.sh-header {
  margin-bottom: 14px;
}
.sh-header h1 {
  font-size: var(--font-size-metric);
  font-weight: 800;
  margin: 0;
}

.sh-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.sh-filters {
  justify-content: flex-start;
  margin-bottom: 16px;
  padding: 0;
  background: transparent;
  border: 0;
}

.sh-date-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  color: var(--text-secondary);
}

.sh input,
.sh select {
  font: inherit;
  height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: 7px;
  background-color: var(--bg) !important;
  color: var(--text-primary);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
  transition: box-shadow 0.15s;
}

.sh input:focus,
.sh select:focus {
  outline: none;
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.35);
}

.sh-search {
  flex: 1;
  min-width: 240px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  height: 36px;
  border: 0;
  border-radius: 7px;
  background: var(--bg);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
}
.sh-search:focus-within {
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.35);
}
.sh-search svg {
  color: var(--text-muted);
  flex-shrink: 0;
}
.sh-search input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0 !important;
  box-shadow: none !important;
  padding: 0;
}

.sh-count {
  margin-bottom: 8px;
}

.sh-scroll {
  overflow: auto;
  border: 0;
  border-radius: 12px;
  background: var(--bg);
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.08);
}

.sh table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
}

.sh th,
.sh td {
  padding: 12px 14px;
  text-align: left;
  border-bottom: 1px solid var(--ln);
  background: var(--bg);
  min-width: 120px;
}

.sh tbody tr:hover td {
  background: rgba(37, 99, 235, 0.06);
}
.sh tbody tr:nth-child(even) td {
  background: var(--bg-row-alt);
}
.sh tbody tr:nth-child(even):hover td {
  background: rgba(37, 99, 235, 0.09);
}
.sh tbody tr:last-child td {
  border-bottom: 0;
}

/* Theme-adaptive Table Header - two rows: section group, then field + filter */
.sh-group-row th {
  position: sticky;
  top: 0;
  z-index: 3;
  height: 34px;
  box-sizing: border-box;
  padding: 8px 14px;
  background: var(--th-bg-solid);
  border-bottom: 1px solid var(--th-accent);
  font-size: var(--font-size-tiny);
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--th-text);
  white-space: nowrap;
  text-align: left;
}

.sh thead tr:last-child th {
  position: sticky;
  top: 34px;
  z-index: 2;
  vertical-align: top;
  background: var(--th-bg);
  border-bottom: 2px solid var(--th-accent);
  white-space: nowrap;
}

.sh-th-label {
  display: block;
  font-weight: 700;
  font-size: var(--font-size-body-small);
  letter-spacing: 0.02em;
  color: var(--th-text);
  line-height: 1.2;
}

.sh th input {
  display: block;
  width: 100%;
  height: 32px;
  box-sizing: border-box;
  margin-top: 8px;
  font-size: var(--font-size-body-small);
  font-weight: 400;
  background-color: var(--th-input-bg) !important;
  color: var(--text-primary) !important;
  border: 0;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.08);
}

/* Shipment no (left) and Actions (right) stay put while the rest scrolls horizontally */
.sh-pin-left {
  position: sticky;
  left: 0;
  z-index: 1;
}
.sh-pin-right {
  position: sticky;
  right: 0;
  z-index: 1;
  min-width: 125px;
}
.sh thead th.sh-pin-left,
.sh thead th.sh-pin-right {
  z-index: 4;
}

.sh-empty {
  text-align: center !important;
  padding: 28px !important;
  color: var(--text-muted);
}

.sh small {
  color: var(--text-secondary, #667085);
}

.sh-mode {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.sh .sh-id {
  padding: 0;
  white-space: nowrap;
  border: 0;
  background: none;
  cursor: pointer;
  font: inherit;
  font-weight: 700;
  color: var(--ac);
}
.sh .sh-id:hover {
  text-decoration: underline;
}

.sh-status,
.sh-badge {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 20px;
  font-size: var(--font-size-body-compact, 12px);
  font-weight: 700;
}

.sh-status {
  background: rgba(37, 99, 235, 0.14);
  color: var(--ac);
  white-space: nowrap;
}

.sh-badge {
  background: var(--ac);
  color: #fff;
  border-radius: 6px;
  vertical-align: middle;
}

.sh-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.sh .sh-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 0;
  border-radius: 8px;
  background: var(--th-bg-solid);
  color: var(--ac);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  transition: background 0.15s;
}
.sh .sh-btn:hover {
  background: rgba(37, 99, 235, 0.2);
}

.sh .sh-btn-primary {
  background: var(--ac);
  color: #ffffff;
}
.sh .sh-btn-primary:hover {
  background: #1d4ed8;
  color: #ffffff;
}

/* Drawer */
.sh.sh-back {
  position: fixed;
  inset: 0;
  z-index: 2000;
  padding: 0;
  background: rgba(10, 18, 40, 0.55);
}

.sh-drawer {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 60%;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  animation: sh-in 0.3s ease-out;
}

.sh-drawer header {
  padding: 14px 20px;
  background: var(--th-bg);
  border-bottom: 2px solid var(--th-accent);
}
.sh-drawer h2 {
  margin: 0 0 4px;
}

.sh-body {
  flex: 1;
  overflow-y: auto;
}

@keyframes sh-in {
  from {
    transform: translateX(100%);
  }
}

@media (max-width: 900px) {
  .sh-drawer {
    width: 90%;
  }
  .sh-pin-left,
  .sh-pin-right {
    position: static;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sh-drawer {
    animation: none;
  }
}
`;