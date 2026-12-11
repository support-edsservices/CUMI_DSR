// File: frontend/app/shipment-register/history/page.tsx
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Eye, Pencil, Plus, Search, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import ShipmentWizard from '../ShipmentWizard';
import { MODE_ICONS, STATUSES } from '../Tracker';

type Item = Record<string, string | number | null>;
const API = `${BASE_URL}/api/register`;
const dmy = (v: unknown) => String(v ?? '').replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1');
const val = (it: Item, k: string) => dmy(it[k]) || '-';

// One value per column; everything else is in the View drawer
const COLUMNS: [string, string][] = [
  ['Shipment no', 'ShipmentNo'],
  ['Supplier', 'VendorName'],
  ['PO no', 'PONumbers'],
  ['Invoice no', 'InvoiceNos'],
  ['Mode', 'ShipmentMode'],
  ['BL / MAWB no', 'BLNos'],
  ['Status', 'Status'],
];
// the search box still looks through every field, including the ones not shown
const has = (it: Item, keys: string[], q: string) => !q || keys.some((k) => dmy(it[k]).toLowerCase().includes(q.trim().toLowerCase()));

export default function ShipmentHistoryPage() {
  const { fetchWithAuth } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<string[]>([]);
  const [mode, setMode] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [viewing, setViewing] = useState<Item | null>(null);

  // the table grows with its rows and stops at the bottom of the screen, whatever its size
  const tableBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fit = () => {
      const el = tableBox.current;
      if (el) el.style.maxHeight = `${Math.max(240, window.innerHeight - el.getBoundingClientRect().top - window.scrollY - 20)}px`;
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
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!viewing) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setViewing(null);
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [viewing]);

  const found = items.filter((it) =>
    has(it, Object.keys(it), search) &&
    COLUMNS.every(([, key], i) => has(it, [key], filters[i] ?? '')) &&
    (!mode || String(it.ShipmentMode ?? '').split(', ').includes(mode)) &&
    (!status || it.Status === status) &&
    (!from || String(it.FirstPODate ?? '') >= from) &&
    (!to || (!!it.FirstPODate && String(it.FirstPODate) <= to))
  );

  const editHref = (no: string) => `/shipment-register/entry?no=${encodeURIComponent(no)}`;

  const cell = (it: Item, key: string) => {
    if (key === 'ShipmentNo') return <button type="button" className="sh-id" onClick={() => setViewing(it)}>{it.ShipmentNo}</button>;
    if (key === 'Status') return <span className="sh-status">{val(it, key)}</span>;
    if (key === 'ShipmentMode') {
      const Icon = MODE_ICONS[String(it.ShipmentMode ?? '').split(', ')[0] as keyof typeof MODE_ICONS];
      return <span className="sh-mode">{Icon && <Icon size={15} />} {val(it, key)}</span>;
    }
    return val(it, key);
  };

  return (
    <main className="sh">
      <style>{CSS}</style>
      <div className="sh-row">
        <h1>Shipment history</h1>
        <Link className="sh-btn" href="/shipment-register/entry"><Plus size={16} /> New shipment</Link>
      </div>
      <div className="sh-row sh-filters">
        <label className="sh-search"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search supplier, PO, invoice, BL" /></label>
        <label>PO date from <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>to <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <select aria-label="Mode" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="">All modes</option>{Object.keys(MODE_ICONS).map((m) => <option key={m}>{m}</option>)}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>{STATUSES.map((m) => <option key={m}>{m}</option>)}
        </select>
      </div>
      <b>Shipment register and records ({found.length} matching)</b>

      <div className="sh-scroll" ref={tableBox}>
        <table>
          <thead>
            <tr>
              {COLUMNS.map(([label], i) => (
                <th key={label}>{label}
                  <input aria-label={`Filter ${label}`} placeholder="Filter…" value={filters[i] ?? ''} onChange={(e) => setFilters((f) => { const next = [...f]; next[i] = e.target.value; return next; })} />
                </th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {found.map((it) => (
              <tr key={String(it.ShipmentNo)}>
                {COLUMNS.map(([, key]) => <td key={key}>{cell(it, key)}</td>)}
                <td>
                  <div className="sh-actions">
                    <button type="button" className="sh-btn" onClick={() => setViewing(it)}><Eye size={15} /> View</button>
                    <Link className="sh-btn" aria-label="Edit" href={editHref(String(it.ShipmentNo))}><Pencil size={15} /></Link>
                  </div>
                </td>
              </tr>
            ))}
            {!found.length && (
              <tr><td colSpan={COLUMNS.length + 1}>
                {state === 'loading' ? 'Loading shipments…' : state === 'error' ? 'Could not load shipments. Check that the backend is running and reload.' : items.length ? 'No shipment matches these filters.' : 'No shipments yet. Add one with New shipment.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {viewing && createPortal(
        <div className="sh sh-back" onClick={() => setViewing(null)}>
          <style>{CSS}</style>
          <aside className="sh-drawer" role="dialog" aria-modal="true" aria-label={`Shipment ${viewing.ShipmentNo}`} onClick={(e) => e.stopPropagation()}>
            <header className="sh-row">
              <div>
                <h2>{viewing.VendorName ?? 'Shipment'} <span className="sh-badge">{viewing.ShipmentNo}</span></h2>
                <small>{val(viewing, 'Category')} • {val(viewing, 'ShipmentMode')}</small>
              </div>
              <div className="sh-actions">
                <Link className="sh-btn" href={editHref(String(viewing.ShipmentNo))}><Pencil size={15} /> Edit</Link>
                <button type="button" className="sh-btn" aria-label="Close" onClick={() => setViewing(null)}><X size={17} /></button>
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
.sh{--ln:var(--border,#d5dbe8);--ac:var(--accent-blue,#1565e0);--bg:var(--bg-card,#fff);width:100%;box-sizing:border-box;padding:16px;font-family:var(--font-family,inherit);font-size:var(--font-size-body,14px);color:var(--text-primary,#0f1c3f)}
.sh-row{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px}
.sh-filters{justify-content:flex-start;margin-bottom:14px}
.sh input,.sh select{font:inherit;height:36px;padding:0 10px;border:1px solid var(--ln);border-radius:7px;background:var(--bg);color:inherit}
.sh-search{flex:1;min-width:220px;display:flex;align-items:center;gap:8px}.sh-search input{flex:1;min-width:0}
.sh-scroll{overflow:auto;margin-top:10px;border:1px solid var(--ln);border-radius:12px;background:var(--bg)}
.sh table{width:100%;border-collapse:separate;border-spacing:0}
.sh th,.sh td{padding:12px 14px;text-align:left;vertical-align:middle;border-bottom:1px solid var(--ln);background:var(--bg);min-width:110px}
.sh tbody tr:nth-child(even) td{background:var(--bg-secondary,#e9eff8)}
.sh th{position:sticky;top:0;z-index:2;background:var(--bg-secondary,#e9eff8);white-space:nowrap}
.sh th input{display:block;width:100%;box-sizing:border-box;margin-top:8px;font-weight:400}
.sh td:first-child,.sh th:first-child{position:sticky;left:0;z-index:1}
.sh td:last-child,.sh th:last-child{position:sticky;right:0;z-index:1;min-width:0}
.sh th:first-child,.sh th:last-child{z-index:3}
.sh small{color:var(--text-secondary,#667085)}
.sh-mode{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.sh .sh-id{padding:0;white-space:nowrap;border:0;background:none;cursor:pointer;font:inherit;font-weight:700;color:var(--ac)}
.sh-status,.sh-badge{display:inline-block;padding:3px 10px;border-radius:20px;font-size:var(--font-size-body-compact,12px);font-weight:700}
.sh-status{background:rgba(59,130,246,.14);color:var(--ac);white-space:nowrap}
.sh-badge{background:var(--ac);color:#fff;border-radius:6px;vertical-align:middle}
.sh-actions{display:flex;gap:8px;align-items:center}
.sh .sh-btn{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border:1px solid var(--ln);border-radius:8px;background:var(--bg);color:var(--ac);font:inherit;font-weight:600;cursor:pointer;text-decoration:none}
.sh.sh-back{position:fixed;inset:0;z-index:2000;padding:0;background:rgba(10,18,40,.55)}
.sh-drawer{position:absolute;top:0;right:0;bottom:0;width:60%;display:flex;flex-direction:column;background:var(--bg);animation:sh-in .3s ease-out}
.sh-drawer header{padding:14px 20px;border-bottom:1px solid var(--ln)}.sh-drawer h2{margin:0 0 4px}
.sh-body{flex:1;overflow-y:auto}
@keyframes sh-in{from{transform:translateX(100%)}}
@media(max-width:900px){.sh-drawer{width:90%}.sh td:first-child,.sh th:first-child,.sh td:last-child,.sh th:last-child{position:static}.sh th:first-child,.sh th:last-child{position:sticky}}
@media(prefers-reduced-motion:reduce){.sh-drawer{animation:none}}
`;