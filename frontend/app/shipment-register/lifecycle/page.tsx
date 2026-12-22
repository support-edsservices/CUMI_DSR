// File: frontend/app/shipment-register/lifecycle/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays, CheckSquare, Hash, Paperclip, Type, Package, X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import SearchableSelect from '@/components/SearchableSelect';
import Tracker from '../Tracker';
import { groupByLine } from '../schema';
import { analyse, show, ICONS, LABEL, CHARGES, type Row, type Data, type State } from '../completion';

const API = `${BASE_URL}/api/register`;

const FIELD_ICONS: Record<string, typeof Package> = { d: CalendarDays, n: Hash, f: Paperclip, c: CheckSquare };

export default function LifeCyclePage() {
  const { fetchWithAuth } = useAuth();
  const [list, setList] = useState<Row[]>([]);
  const [no, setNo] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const get = async (url: string) => {
    const res = await fetchWithAuth(url);
    if (!res.ok) throw new Error();
    return res.json();
  };

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('no') ?? '';
    get(API)
      .then((rows: Row[]) => {
        setList(rows);
        setNo(asked || rows[0]?.ShipmentNo || '');
      })
      .catch(() => setError('Could not load shipments. Reload the page to try again.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!no) return;
    let current = true; // ignore a slow reply for a shipment no longer selected
    setData(null);
    setOpen(null);
    setError('');
    window.history.replaceState(null, '', `?no=${encodeURIComponent(no)}`);
    get(`${API}/${encodeURIComponent(no)}`)
      .then((d: Data) => current && setData(d))
      .catch(() => current && setError(`Could not load shipment ${no}.`));
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [no]);

  const items = data ? analyse(data).flatMap((p) => p.items.map((i) => ({ ...i, phase: p.title }))) : [];
  const required = items.filter((i) => !i.optional);
  const done = required.filter((i) => i.state === 'done').length;
  const percent = required.length ? Math.round((done / required.length) * 100) : 0;
  const next = required.find((i) => i.state !== 'done');
  const sel = items.find((i) => i.table.name === open);
  const SelIcon = sel ? ICONS[sel.table.name] : Package;
  const head = data?.Shipment?.[0] ?? {};
  const selPercent = sel?.total ? Math.round((sel.count / sel.total) * 100) : 0;

  return (
    <main className="lc">
      <style>{CSS}</style>
      <header>
        <h1>Import life cycle</h1>
        <label className="lc-shipment-picker">Shipment{' '}
          <SearchableSelect
            value={no}
            onChange={setNo}
            options={list.map((s) => ({ value: s.ShipmentNo, label: `${s.ShipmentNo} – ${s.VendorName || 'No vendor'}` }))}
            placeholder="Search shipment no. or vendor…"
            ariaLabel="Shipment"
            style={{ padding: '6px 8px', fontSize: 'inherit' }}
          />
        </label>
      </header>
      {error && <p role="alert">{error}</p>}
      {!error && !data && <p>{no ? 'Loading…' : 'No shipments to show yet.'}</p>}

      {data && (
        <>
          <Tracker
            status={head.Status}
            mode={data.Transport?.[0]?.ShipmentMode}
            notes={[data.PurchaseOrder?.[0]?.POCreatedDate, data.Transport?.[0]?.BLDate, data.PurchaseOrder?.[0]?.ExpectedDateETA, data.BillOfEntry?.[0]?.BOEDate, data.GRNDocuments?.[0]?.GRNDate]}
          />

          <section className="lc-card">
            <div className="lc-wheel">
              <div className="lc-center">
                <div className="lc-donut" style={{ background: `conic-gradient(#0f9d58 ${percent}%, var(--border,#d5dbe8) 0)` }}>
                  <div><b>{percent}%</b><small>{done} of {required.length} steps</small></div>
                </div>
                <strong>{data.PurchaseOrder?.[0]?.VendorName || 'No vendor'}</strong>
                <small>{head.Material || 'No material'}</small>
                {next && <button type="button" onClick={() => setOpen(next.table.name)}>Next: {next.table.title}</button>}
              </div>
              {items.map((i, n) => {
                const Icon = ICONS[i.table.name];
                const angle = (n / items.length) * 2 * Math.PI - Math.PI / 2; // start at 12 o'clock
                const pos = { '--x': `${50 + 42 * Math.cos(angle)}%`, '--y': `${50 + 42 * Math.sin(angle)}%` } as React.CSSProperties;
                return (
                  <button
                    key={i.table.name} type="button" style={pos} aria-haspopup="dialog"
                    className={`lc-node ${i.state}${i === next ? ' next' : ''}`}
                    aria-label={`${n + 1}. ${i.table.title}: ${LABEL[i.state]}`}
                    onClick={() => setOpen(i.table.name)}
                  >
                    <span><Icon size={24} /><em>{n + 1}</em></span>
                    <b>{i.table.title}</b>
                  </button>
                );
              })}
            </div>
            <div className="lc-legend">
              {(Object.keys(LABEL) as State[]).map((k) => <span key={k} className={k}><i />{LABEL[k]}</span>)}
            </div>
          </section>
        </>
      )}

      {sel && (
        <dialog
          key={sel.table.name}
          ref={(d) => { if (d && !d.open) d.showModal(); }}
          aria-labelledby="lc-title"
          onClose={() => setOpen(null)}
          onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        >
          <div className="lc-box">
            <div className={`lc-head ${sel.state}`}>
              <span className="lc-headicon"><SelIcon size={30} /></span>
              <div className="lc-title">
                <h2 id="lc-title">{sel.table.title}</h2>
                <p>{sel.phase} stage{sel.optional ? ', optional' : ''}</p>
                <span>{LABEL[sel.state]}</span>
                {sel.rows.length > 0 && <span>{sel.count} filled</span>}
                {sel.rows.length > 0 && sel.total > sel.count && <span>{sel.total - sel.count} missing</span>}
              </div>
              <div className="lc-ring" style={{ background: `conic-gradient(#fff ${selPercent}%, rgba(255,255,255,.28) 0)` }}>
                <b>{selPercent}%</b>
              </div>
              <button type="button" className="lc-close" aria-label="Close" onClick={() => setOpen(null)}><X size={20} /></button>
            </div>
            <div className="lc-body">
              {!sel.rows.length && (
                <div className="lc-blank">
                  <SelIcon size={44} />
                  <b>Nothing entered yet</b>
                  <span>Use Update shipment to add the {sel.table.title} details.</span>
                </div>
              )}
              {sel.rows.map((row, r) => (
                <div key={r} className="lc-record">
                  {sel.rows.length > 1 && <h3><i>{r + 1}</i>Record {r + 1} of {sel.rows.length}</h3>}
                  <dl>
                    {groupByLine(sel.table.fields).map((line, li) => (
                      <div className="lc-line" key={li}>
                        {line.map((f) => {
                          const value = f.key === 'ExchangeRate' && row.POCurrency === 'INR' ? '1' : show(f, row[f.key]);
                          const FieldIcon = FIELD_ICONS[f.type] ?? Type;
                          return (
                            <div key={f.key} className={value === null ? 'empty' : ''}>
                              <dt><FieldIcon size={14} />{f.label}</dt>
                              <dd>{value ?? 'Not entered'}</dd>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                    {sel.table.name === 'CHAAgent' && (
                      <div className="lc-line">
                        <div>
                          <dt>Total charges</dt>
                          <dd>₹{CHARGES.reduce((sum, k) => sum + Number(row[k] || 0), 0).toLocaleString('en-IN')}</dd>
                        </div>
                      </div>
                    )}
                  </dl>
                </div>
              ))}
            </div>
            <footer>
              <Link href={`/shipment-register/entry?no=${encodeURIComponent(no)}`}>Update shipment</Link>
            </footer>
          </div>
        </dialog>
      )}
    </main>
  );
}
const CSS = `
.lc{width:100%;box-sizing:border-box;padding:4px;color:var(--text-primary,#14213d)}
.lc header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:4px}
.lc-shipment-picker{display:flex;align-items:center;gap:8px;width:min(100%,320px)}
.lc-shipment-picker>div{flex:1;min-width:0}
.lc button{font:inherit;color:inherit;cursor:pointer}
.lc .done{--c:#0f9d58}.lc .partial{--c:#d98200}.lc .todo{--c:#d92d20}.lc .unused{--c:#8a94a8}
.lc-card{background:var(--bg-card,#fff);border:1px solid var(--border,#d5dbe8);border-radius:16px;padding:8px 16px;margin-top:6px}
.lc-wheel{position:relative;width:min(100%,56vh,480px);aspect-ratio:1;margin:0 auto}
.lc-wheel::before{content:'';position:absolute;inset:8%;border-radius:50%;border:2px dashed var(--border,#c5cde0)}
.lc-node{position:absolute;left:var(--x);top:var(--y);width:18%;transform:translate(-50%,-24px);display:flex;flex-direction:column;align-items:center;gap:4px;padding:0;border:0;background:none}
.lc-node span{position:relative;display:flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:50%;border:3px solid var(--c);background:var(--bg-card,#fff);background-image:linear-gradient(color-mix(in srgb,var(--c) 14%,transparent),color-mix(in srgb,var(--c) 14%,transparent));color:var(--c);transition:transform .15s,box-shadow .15s}
.lc-node.unused span{border-style:dashed}
.lc-node:hover span,.lc-node:focus-visible span{transform:scale(1.1);box-shadow:0 0 0 5px color-mix(in srgb,var(--c) 22%,transparent)}
.lc-node.next span{box-shadow:0 0 0 5px color-mix(in srgb,#1565e0 30%,transparent)}
.lc-node em{position:absolute;top:-5px;right:-5px;width:18px;height:18px;border-radius:50%;background:var(--c);color:#fff;font-size:var(--font-size-micro);font-weight:700;line-height:18px;font-style:normal}
.lc-node b{font-size:var(--font-size-micro);line-height:1.15;text-align:center}
.lc-center{position:absolute;inset:22%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-align:center}
.lc-donut{width:112px;height:112px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin-bottom:4px}
.lc-donut>div{width:88px;height:88px;border-radius:50%;background:var(--bg-card,#fff);display:flex;flex-direction:column;align-items:center;justify-content:center}
.lc-donut b{font-size:var(--font-size-display-large);line-height:1}
.lc small{color:var(--text-secondary,#667085)}
.lc .lc-center button{margin-top:6px;padding:6px 14px;border:0;border-radius:999px;background:#0365ce;color:#fff;font-weight:700}
.lc-legend{display:flex;justify-content:center;flex-wrap:wrap;gap:18px;margin-top:10px;font-size:var(--font-size-tiny)}
.lc-legend span{display:flex;align-items:center;gap:6px}
.lc-legend i{width:12px;height:12px;border-radius:50%;background:var(--c)}
.lc dialog{position:fixed;inset:0;margin:auto;width:min(860px,94vw);height:fit-content;max-height:88vh;padding:0;border:0;border-radius:22px;overflow:hidden;background:var(--bg-card,#fff);color:var(--text-primary,#14213d);box-shadow:0 30px 80px rgba(4,12,32,.45)}
.lc dialog[open]{animation:lc-pop .22s ease-out}
.lc dialog::backdrop{background:rgba(8,18,40,.65);backdrop-filter:blur(5px)}
@keyframes lc-pop{from{opacity:0;transform:scale(.92)}}
@media(prefers-reduced-motion:reduce){.lc dialog[open]{animation:none}}
.lc-box{display:flex;flex-direction:column;max-height:88vh}
.lc-head{position:relative;display:flex;align-items:center;gap:18px;padding:26px 68px 22px 24px;color:#fff;background:linear-gradient(120deg,color-mix(in srgb,var(--c) 55%,#000),color-mix(in srgb,var(--c) 88%,#000))}
.lc-headicon{display:flex;flex:none;padding:17px;border-radius:50%;background:rgba(255,255,255,.18);box-shadow:0 0 0 7px rgba(255,255,255,.09)}
.lc-title{flex:1;min-width:0}
.lc-head h2{margin:0;font-size:var(--font-size-display);color:#fff}
.lc-title p{margin:2px 0 10px;opacity:.9}
.lc-title span{display:inline-block;margin:0 6px 4px 0;padding:3px 12px;border-radius:999px;font-size:var(--font-size-micro);font-weight:700;background:rgba(255,255,255,.2)}
.lc-ring{flex:none;width:80px;height:80px;border-radius:50%;display:flex;align-items:center;justify-content:center;position:relative}
.lc-ring::before{content:'';position:absolute;inset:8px;border-radius:50%;background:color-mix(in srgb,var(--c) 70%,#000)}
.lc-ring b{position:relative;font-size:var(--font-size-nav-section)}
.lc .lc-close{position:absolute;top:14px;right:14px;display:flex;padding:7px;border:0;border-radius:50%;color:#fff;background:rgba(255,255,255,.2)}
.lc .lc-close:hover{background:rgba(255,255,255,.35)}
.lc-body{overflow-y:auto;padding:20px 24px}
.lc-record+.lc-record{margin-top:20px}
.lc h3{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:var(--font-size-compact)}
.lc h3 i{width:24px;height:24px;border-radius:50%;background:#0365ce;color:#fff;font-style:normal;font-size:var(--font-size-micro);line-height:24px;text-align:center}
.lc dl{display:flex;flex-direction:column;gap:10px;margin:0}
.lc-line{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
.lc dl>.lc-line>div{padding:10px 14px;border-radius:12px;background:var(--bg-secondary,#f1f4fa);border-left:4px solid #0f9d58}
.lc dl>.lc-line>div.empty{background:none;border:1px dashed var(--border,#c5cde0);border-left:4px solid #f0a020}
.lc dt{display:flex;align-items:center;gap:6px;font-size:var(--font-size-micro);color:var(--text-secondary,#667085)}
.lc dd{margin:4px 0 0;font-size:var(--font-size-body);font-weight:700;overflow-wrap:anywhere}
.lc .empty dd{font-size:var(--font-size-compact);font-weight:400;color:var(--text-secondary,#8a94a8)}
.lc-blank{display:flex;flex-direction:column;align-items:center;gap:8px;padding:30px;text-align:center;color:var(--text-secondary,#667085)}
@media(max-width:560px){.lc-ring,.lc-headicon{display:none}}
.lc footer{display:flex;justify-content:flex-end;padding:12px 20px;border-top:1px solid var(--border,#d5dbe8)}
.lc footer a{padding:8px 16px;border-radius:8px;background:#0365ce;color:#fff;text-decoration:none;font-weight:700}
@media(max-width:700px){
.lc-wheel{aspect-ratio:auto;display:grid;grid-template-columns:repeat(3,1fr);gap:16px 6px}
.lc-wheel::before{display:none}
.lc-center{position:static;grid-column:1/-1}
.lc-node{position:static;width:auto;transform:none}
}
`;