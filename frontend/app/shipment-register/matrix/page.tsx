// File: frontend/app/shipment-register/matrix/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Pencil, Search, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import { TABLES, groupByLine } from '../schema';
import { analyseSection, show, ICONS, LABEL, type Data, type State, type SectionResult, SECTION_ORDER } from '../completion';

const API = `${BASE_URL}/api/register`;
type Row = Record<string, any>;

type ShipmentRow = { no: string; vendor: string; sections: Record<string, SectionResult> };

export default function StatusMatrixPage() {
  const { fetchWithAuth } = useAuth();
  const [rows, setRows] = useState<ShipmentRow[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<{ no: string; section: string } | null>(null);

  useEffect(() => {
    const get = async (url: string) => {
      const res = await fetchWithAuth(url);
      if (!res.ok) throw new Error();
      return res.json();
    };
    (async () => {
      try {
        const list: Row[] = await get(API);
        const details = await Promise.all(list.map((s) => get(`${API}/${encodeURIComponent(s.ShipmentNo)}`).catch(() => null)));
        setRows(list.map((s, i) => {
          const data: Data = details[i] ?? {};
          const sections: Record<string, SectionResult> = {};
          SECTION_ORDER.forEach((name) => { sections[name] = analyseSection(name, data); });
          return { no: s.ShipmentNo, vendor: s.VendorName || 'No vendor', sections };
        }));
      } catch {
        setError('Could not load shipments. Reload the page to try again.');
      }
    })();
  }, [fetchWithAuth]);

  const q = search.trim().toLowerCase();
  const shown = (rows ?? []).filter((r) => !q || r.no.toLowerCase().includes(q) || r.vendor.toLowerCase().includes(q));
  const openRow = shown.find((r) => r.no === open?.no);
  const openResult = open && openRow ? openRow.sections[open.section] : undefined;

  return (
    <main className="sx">
      <style>{CSS}</style>
      <div className="sx-head">
        <div>
          <h1>Shipment status matrix</h1>
        
        </div>
        <div className="sx-legend">
        {(Object.keys(LABEL) as State[]).map((k) => <span key={k} className={k}><i />{LABEL[k]}</span>)}
      </div>
        <label className="sx-search">
          <Search size={16} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search shipment or vendor" aria-label="Search shipments" />
        </label>
      </div>

      {error && <p role="alert" className="sx-muted">{error}</p>}
      {!error && !rows && <p className="sx-muted">Loading…</p>}
      {rows && !shown.length && <p className="sx-muted">No shipments match this search.</p>}

      {shown.length > 0 && (
        <div className="sx-scroll">
          <table>
            <colgroup>
              <col className="sx-col-pin" />
              {SECTION_ORDER.map((name) => <col key={name} />)}
            </colgroup>
            <thead>
              <tr>
                <th className="sx-pin">Shipment</th>
                {SECTION_ORDER.map((name) => {
                  const table = TABLES.find((t) => t.name === name)!;
                  return <th key={name}>{table.title}</th>;
                })}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.no}>
                  <td className="sx-pin">
                    <b>{r.no}</b>
                    <small>{r.vendor}</small>
                  </td>
                  {SECTION_ORDER.map((name) => {
                    const res = r.sections[name];
                    return (
                      <td key={name}>
                        <button
                          type="button"
                          className={`sx-cell ${res.state}`}
                          aria-label={`${res.table.title}: ${LABEL[res.state]}`}
                          onClick={() => setOpen({ no: r.no, section: name })}
                        >
                          {res.state === 'done' ? '✓' : res.state === 'unused' ? '–' : res.total - res.count}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {open && openRow && openResult && (
        <div className="sx-back" onClick={() => setOpen(null)}>
          <div className="sx-dialog" role="dialog" aria-modal="true" aria-label={`${openResult.table.title} for ${open.no}`} onClick={(e) => e.stopPropagation()}>
            <header className={openResult.state}>
              <span className="sx-dialog-icon">{React.createElement(ICONS[open.section], { size: 22 })}</span>
              <div>
                <h2>{openResult.table.title}</h2>
                <small>{open.no} · {openRow.vendor}</small>
              </div>
              <span className="sx-dialog-state">{LABEL[openResult.state]}</span>
              <button type="button" aria-label="Close" onClick={() => setOpen(null)}><X size={18} /></button>
            </header>
            <div className="sx-dialog-body">
              {!openResult.rows.length && <p className="sx-muted">No record yet - every field below is still to be entered.</p>}
              {(openResult.rows.length ? openResult.rows : [{}]).map((row, i) => (
                <div key={i} className="sx-record">
                  {openResult.rows.length > 1 && <h3>Record {i + 1}</h3>}
                  <div className="sx-lines">
                    {groupByLine(openResult.table.fields.filter((f) => f.type !== 'f')).map((line, li) => (
                      <div className="sx-field-grid" key={li}>
                        {line.map((f) => {
                          const value = show(f, row[f.key]);
                          return (
                            <Link
                              key={f.key}
                              href={`/shipment-register/entry?no=${encodeURIComponent(open.no)}`}
                              className={value !== null ? 'sx-field filled' : 'sx-field missing'}
                            >
                              <span className="sx-field-label">{f.label}</span>
                              <span className="sx-field-value">{value ?? 'Not entered'}<Pencil size={12} /></span>
                            </Link>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <footer>
              <Link href={`/shipment-register/entry?no=${encodeURIComponent(open.no)}`}>
                <Pencil size={14} /> Edit this shipment
              </Link>
            </footer>
          </div>
        </div>
      )}
    </main>
  );
}

const CSS = `
.sx{width:100%;box-sizing:border-box;padding:4px;color:var(--text-primary,#14213d)}
.sx-head{display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;margin-bottom:10px}
.sx-head h1{margin:0;font-size:var(--font-size-section-heading);font-weight:800}
.sx-head p{margin:4px 0 0;color:var(--text-secondary,#667085);font-size:var(--font-size-body-compact)}
.sx-search{display:flex;align-items:center;gap:8px;padding:0 12px;height:38px;border-radius:999px;border:1px solid var(--border,#d5dbe8);background:var(--bg-card,#fff)}
.sx-search input{border:0;outline:0;font:inherit;background:none;color:inherit;min-width:200px}
.sx-legend{display:flex;flex-wrap:wrap;gap:16px;margin-bottom:12px;padding:10px 14px;border-radius:10px;background:var(--bg-card,#fff);border:1px solid var(--border,#d5dbe8);font-size:var(--font-size-tiny)}
.sx-legend span{display:flex;align-items:center;gap:6px;font-weight:700}
.sx-legend i{width:10px;height:10px;border-radius:4px}
.sx-legend .done i{background:#0f9d58}.sx-legend .partial i{background:#f59e0b}.sx-legend .todo i{background:#d92d20}.sx-legend .unused i{background:#8a94a8}
.sx-muted{color:var(--text-secondary,#667085)}
.sx-scroll{overflow:auto;border-radius:12px;border:1px solid var(--border,#d5dbe8);background:var(--bg-card,#fff)}
.sx table{table-layout:fixed;border-collapse:separate;border-spacing:0;width:100%;min-width:900px}
.sx-col-pin{width:140px}
.sx th,.sx td{padding:2px 4px;text-align:center;white-space:normal;word-break:break-word;border-bottom:1px solid var(--border,#eef1f7)}
.sx thead th{position:sticky;top:0;z-index:2;background:var(--bg-secondary,#eef2fa);font-size:var(--font-size-micro);font-weight:700;color:var(--text-secondary,#5b6785);line-height:1.25}
.sx td:first-child,.sx th.sx-pin,.sx td.sx-pin{text-align:left}
.sx-pin{position:sticky;left:0;z-index:1;background:var(--bg-card,#fff)}
.sx thead .sx-pin{z-index:3;background:var(--bg-secondary,#eef2fa)}
.sx td.sx-pin{display:flex;flex-direction:column;gap:1px;overflow:hidden}
.sx td.sx-pin b{overflow-wrap:anywhere}
.sx td.sx-pin small{color:var(--text-secondary,#667085);font-size:var(--font-size-micro)}
.sx-cell{width:100%;max-width:36px;height:28px;margin:0 auto;border:0;border-radius:7px;font-weight:800;font-size:var(--font-size-micro);color:#fff;cursor:pointer}
.sx-cell.done{background:#0f9d58}
.sx-cell.partial{background:#f59e0b}
.sx-cell.todo{background:#d92d20}
.sx-cell.unused{background:#c7cdda;color:#5b6785}
.sx-cell:hover{filter:brightness(1.08)}
.sx-back{position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:rgba(10,20,40,.5);padding:16px}
.sx-dialog{width:min(640px,100%);max-height:86vh;display:flex;flex-direction:column;border-radius:16px;overflow:hidden;background:var(--bg-card,#fff);box-shadow:0 24px 60px rgba(10,20,40,.35)}
.sx-dialog header{display:flex;align-items:center;gap:14px;padding:18px 20px;color:#fff}
.sx-dialog header.done{background:linear-gradient(120deg,#0f9d58,#10b981)}
.sx-dialog header.partial{background:linear-gradient(120deg,#d97706,#f59e0b)}
.sx-dialog header.todo{background:linear-gradient(120deg,#b91c1c,#d92d20)}
.sx-dialog header.unused{background:linear-gradient(120deg,#5b6785,#8a94a8)}
.sx-dialog-icon{display:flex;flex:none;padding:10px;border-radius:50%;background:rgba(255,255,255,.2)}
.sx-dialog header h2{margin:0;font-size:var(--font-size-nav-section)}
.sx-dialog header small{opacity:.9}
.sx-dialog-state{margin-left:auto;padding:3px 12px;border-radius:999px;font-size:var(--font-size-micro);font-weight:700;background:rgba(255,255,255,.2)}
.sx-dialog header button{display:flex;border:0;padding:6px;border-radius:50%;color:#fff;background:rgba(255,255,255,.2)}
.sx-dialog-body{overflow-y:auto;padding:18px 20px;display:flex;flex-direction:column;gap:16px}
.sx-record h3{margin:0 0 8px;font-size:var(--font-size-compact);font-weight:700}
.sx-lines{display:flex;flex-direction:column;gap:8px}
.sx-field-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin:0}
.sx-field{display:block;padding:8px 10px;border-radius:9px;text-decoration:none;color:inherit;border-left:4px solid transparent}
.sx-field.filled{background:var(--bg-secondary,#f1f4fa);border-left-color:#0f9d58}
.sx-field.missing{border:1px dashed var(--border,#c5cde0);border-left:4px dashed #d92d20}
.sx-field-label{display:block;font-size:var(--font-size-micro);color:var(--text-secondary,#667085)}
.sx-field-value{display:flex;align-items:center;gap:6px;margin:3px 0 0;font-weight:700;font-size:var(--font-size-tiny)}
.sx-field-value svg{opacity:0;transition:opacity .15s}
.sx-field:hover .sx-field-value svg{opacity:1}
.sx-dialog footer{display:flex;justify-content:flex-end;padding:12px 20px;border-top:1px solid var(--border,#eef1f7)}
.sx-dialog footer a{display:flex;align-items:center;gap:6px;padding:8px 16px;border-radius:8px;background:#0365ce;color:#fff;text-decoration:none;font-weight:700}
@media(max-width:700px){.sx-dialog header{flex-wrap:wrap}.sx-dialog-state{order:3;margin-left:0}}
`;
