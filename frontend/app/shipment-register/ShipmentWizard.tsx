// File: frontend/app/shipment-register/ShipmentWizard.tsx
'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Plus, Save, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import Tracker from './Tracker';
import { TABLES, type Field, type FormData, type Row, type Table } from './schema';

const API = `${BASE_URL}/api/register`;
const TITLES = [...TABLES.map((x) => x.title), 'Review and submit'];

export default function ShipmentWizard({ shipmentNo, readOnly = false }: { shipmentNo?: string; readOnly?: boolean }) {
  const { fetchWithAuth } = useAuth();
  const [data, setData] = useState<FormData>({});
  const [openList, setOpenList] = useState<number[]>([0]);
  const box = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState(shipmentNo ?? '');
  const [loading, setLoading] = useState(!!shipmentNo);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: '', error: false });

  useEffect(() => {
    if (!shipmentNo) return;
    (async () => {
      try {
        const res = await fetchWithAuth(`${API}/${encodeURIComponent(shipmentNo)}`);
        if (!res.ok) throw new Error();
        const json: Record<string, Record<string, unknown>[]> = await res.json();
        setData(Object.fromEntries(Object.entries(json).map(([name, rows]) => [
          name,
          rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? '' : String(v)]))),
        ])));
      } catch {
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    })();
    // load once per shipment
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipmentNo]);

  const rowsOf = (name: string): Row[] => (data[name]?.length ? data[name] : [{}]);
  const setValue = (name: string, i: number, key: string, value: string) =>
    setData((d) => {
      const rows = d[name]?.length ? [...d[name]] : [{}];
      rows[i] = { ...rows[i], [key]: value };
      return { ...d, [name]: rows };
    });

  const go = (i: number) => {
    // the view keeps earlier sections open; the entry form opens one at a time
    setOpenList((list) => (readOnly ? [...new Set([...list, i])] : [i]));
    setTimeout(() => box.current?.querySelector(`[data-panel="${i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };
  const toggle = (i: number) => {
    setOpenList((list) => (list.includes(i) ? list.filter((x) => x !== i) : readOnly ? [...list, i] : [i]));
  };
  const progress = (table: Table): 'done' | 'part' | 'none' => {
    const rows = data[table.name] ?? [];
    const keys = table.fields.filter((f) => f.type !== 'c' && f.key !== 'AttachmentLink').map((f) => f.key);
    if (!rows.some((r) => keys.some((k) => r[k]))) return 'none';
    return rows.every((r) => keys.every((k) => r[k])) ? 'done' : 'part';
  };

  const save = async () => {
    const no = (data.Shipment?.[0]?.ShipmentNo ?? '').trim();
    if (!no) {
      go(0);
      setMessage({ text: 'Enter the shipment no before saving.', error: true });
      return;
    }
    setBusy(true);
    try {
      const res = await fetchWithAuth(saved ? `${API}/${encodeURIComponent(saved)}` : API, {
        method: saved ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof json.detail === 'string' ? json.detail : 'Could not save the shipment.');
      setSaved(no);
      setMessage({ text: `Shipment ${no} saved.`, error: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Could not save the shipment.', error: true });
    } finally {
      setBusy(false);
    }
  };

  const control = (table: Table, f: Field, i: number, row: Row) => {
    const common = {
      id: `${table.name}-${f.key}-${i}`,
      className: 'sw-input',
      value: row[f.key] ?? '',
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValue(table.name, i, f.key, e.target.value),
    };
    if (f.type === 's')
      return (
        <select {...common}>
          <option value="">Select {f.label.toLowerCase()}</option>
          {f.options.map((o) => <option key={o}>{o}</option>)}
        </select>
      );
    if (f.type === 'c')
      return <input id={common.id} type="checkbox" checked={row[f.key] === '1'} onChange={(e) => setValue(table.name, i, f.key, e.target.checked ? '1' : '0')} />;
    return (
      <input
        {...common}
        type={f.type === 'd' ? 'date' : f.type === 'n' ? 'number' : 'text'}
        step={f.key === 'DueDays' ? 1 : 'any'}
        placeholder={`Enter ${f.label.toLowerCase()}`}
        readOnly={f.key === 'ShipmentNo' && !!saved}
      />
    );
  };

  const display = (f: Field, v: string) => {
    if (f.type === 'c') return v === '1' ? 'Yes' : 'No';
    if (f.type === 'd') return v.split('-').reverse().join('-');
    if (f.key === 'AttachmentLink' && /^https?:\/\//i.test(v)) return <a href={v} target="_blank" rel="noreferrer">Open attachment</a>;
    return v;
  };

  const summary = (tables: Table[]) => {
    const blocks = tables.flatMap((table) =>
      (data[table.name] ?? []).map((row, i) => {
        const filled = table.fields.filter((f) => row[f.key] && !(f.type === 'c' && row[f.key] === '0'));
        if (!filled.length) return null;
        return (
          <section key={`${table.name}-${i}`}>
            <h4>{table.title}{i > 0 ? ` ${i + 1}` : ''}</h4>
            <dl className="sw-grid">
              {filled.map((f) => <div key={f.key}><dt>{f.label}</dt><dd>{display(f, row[f.key])}</dd></div>)}
            </dl>
          </section>
        );
      })
    ).filter(Boolean);
    return blocks.length ? blocks : <p className="sw-muted">Nothing entered yet.</p>;
  };

  if (loading) return <p style={{ padding: 24 }}>Loading shipment…</p>;
  if (loadFailed) return <p role="alert" style={{ padding: 24 }}>Could not load this shipment. Check the connection and open it again.</p>;

  const count = readOnly ? TABLES.length : TITLES.length;

  return (
    <div className="sw" ref={box}>
      <style>{CSS}</style>
      {readOnly && (
        <Tracker
          status={data.Shipment?.[0]?.Status}
          mode={data.Transport?.[0]?.ShipmentMode}
          notes={[data.PurchaseOrder?.[0]?.CountryOfOrigin, data.Transport?.[0]?.ShipmentMode, data.Transport?.[0]?.PortOfDelivery, data.CHAAgent?.[0]?.CHAAgentName, data.GRNDocuments?.[0]?.GRNNumber]}
        />
      )}
      <div>
          {readOnly && (
            <button type="button" className="sw-link" onClick={() => setOpenList(openList.length === count ? [] : TABLES.map((_, i) => i))}>
              {openList.length === count ? 'Shrink all' : 'Expand all'}
            </button>
          )}
          {TITLES.slice(0, count).map((title, s) => {
            const table = TABLES[s];
            const open = openList.includes(s);
            const state = table ? progress(table) : 'none';
            return (
              <div key={title} data-panel={s} className={`sw-step ${state}`}>
                <button type="button" className="sw-ball" onClick={() => toggle(s)} aria-label={`${s + 1}. ${title}`}>
                  {state === 'done' ? <Check size={18} /> : s + 1}
                </button>
                <div className={`sw-panel${open ? ' open' : ''}`}>
                <button type="button" className="sw-head" aria-expanded={open} onClick={() => toggle(s)}>
                  <b>{title}</b>
                  {table && <small>{{ done: 'Complete', part: 'Partially complete', none: 'Not started' }[state]}</small>}
                  {open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                </button>
                {open && (
                  <div className="sw-body">
                    {readOnly ? summary([table]) : !table ? summary(TABLES) : (
                      <section>
                      {rowsOf(table.name).map((row, i) => (
                        <div key={i} className="sw-row">
                          <div className="sw-grid">
                            {table.fields.map((f) => (
                              <div key={f.key}>
                                <label htmlFor={`${table.name}-${f.key}-${i}`}>{f.label}{f.key === 'ShipmentNo' && <em> *</em>}</label>
                                {control(table, f, i, row)}
                              </div>
                            ))}
                          </div>
                          {i > 0 && (
                            <button type="button" className="sw-link" onClick={() => setData((d) => ({ ...d, [table.name]: d[table.name].filter((_, x) => x !== i) }))}>
                              <Trash2 size={15} /> Remove
                            </button>
                          )}
                        </div>
                      ))}
                      {table.name !== 'Shipment' && (
                        <button type="button" className="sw-link" onClick={() => setData((d) => ({ ...d, [table.name]: [...rowsOf(table.name), {}] }))}>
                          <Plus size={15} /> Add another {table.title}
                        </button>
                      )}
                      </section>
                    )}
                    {!readOnly && (
                      <div className="sw-actions">
                        {s > 0 && <button type="button" className="sw-btn ghost" onClick={() => go(s - 1)}><ArrowLeft size={16} /> Back</button>}
                        {s < count - 1 && <button type="button" className="sw-btn" onClick={() => go(s + 1)}>Next <ArrowRight size={16} /></button>}
                        <button type="button" className={`sw-btn${s < count - 1 ? ' ghost' : ''}`} disabled={busy} onClick={save}><Save size={16} /> {busy ? 'Saving…' : s < count - 1 ? 'Save' : 'Submit'}</button>
                      </div>
                    )}
                  </div>
                )}
                </div>
              </div>
            );
          })}
          {message.text && <p role={message.error ? 'alert' : 'status'} className={`sw-msg${message.error ? ' err' : ''}`}>{message.text}</p>}
      </div>
    </div>
  );
}

const CSS = `
.sw{font-family:var(--font-family,inherit);--ac:var(--accent-blue,#1565e0);--ln:var(--border,#d5dbe8);color:var(--text-primary,#0f1c3f);background:var(--bg-card,#fff);padding:20px;border-radius:12px}
.sw button{font:inherit;cursor:pointer;background:none;border:0;color:inherit}
.sw button:focus-visible{outline:2px solid var(--ac);outline-offset:2px}
.sw{container-type:inline-size}
.sw-step{display:grid;grid-template-columns:38px minmax(0,1fr);column-gap:14px;position:relative;padding-bottom:12px;scroll-margin-top:8px}
.sw-step::before{content:'';position:absolute;left:17px;top:46px;bottom:-8px;width:4px;border-radius:4px;background:var(--ln)}
.sw-step:last-of-type::before{display:none}
.sw-step.done::before{background:var(--accent-green,#10b981)}
.sw .sw-ball{position:sticky;top:8px;z-index:1;align-self:start;display:flex;align-items:center;justify-content:center;width:38px;height:38px;margin-top:8px;padding:0;border-radius:50%;border:3px solid var(--ln);background:var(--bg-card,#fff);font-weight:700;transition:box-shadow .2s}
.sw .done>.sw-ball{background:var(--accent-green,#10b981);border-color:var(--accent-green,#10b981);color:#fff}
.sw .part>.sw-ball{border-color:#f59e0b;color:#b45309}
.sw .sw-step:has(>.open)>.sw-ball{box-shadow:0 0 0 5px rgba(59,130,246,.22)}
.sw svg{flex:none}
.done .sw-head small{color:var(--accent-green,#087f5b)}.part .sw-head small{color:#b45309}
.sw-head small{font-size:var(--font-size-body-compact,12px);color:var(--text-secondary,#667085)}
.sw-panel{border:1px solid var(--ln);border-radius:10px;min-width:0}
.sw-panel.open{border-color:var(--ac)}
.sw .sw-head{border-radius:9px;display:flex;align-items:center;gap:16px;width:100%;padding:16px 22px;text-align:left;background:var(--bg-secondary,#f5f7fc)}
.sw .open>.sw-head{border-radius:9px 9px 0 0;background:rgba(59,130,246,.12);color:var(--ac)}
.sw-head b{flex:1;color:var(--text-primary,#0f1c3f)}
.sw-body{padding:18px 22px}
.sw h4{margin:6px 0 12px;font-size:var(--font-size-body,14px);color:var(--ac)}
.sw section{margin-bottom:20px}
.sw-row+.sw-row{border-top:1px dashed var(--ln);margin-top:14px;padding-top:14px}
.sw-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(220px,100%),1fr));gap:16px 26px;margin:0}
.sw label{display:block;margin-bottom:6px;font-size:var(--font-size-body,14px);font-weight:500}.sw em{color:#e5484d;font-style:normal}
.sw-input{width:100%;box-sizing:border-box;height:40px;padding:0 12px;border:1px solid var(--ln);border-radius:7px;background:var(--bg-card,#fff);color:inherit;font:inherit;font-size:var(--font-size-body,14px)}
.sw-input:focus{outline:2px solid var(--ac);border-color:transparent}
.sw dt,.sw-muted{font-size:var(--font-size-body-compact,12px);color:var(--text-secondary,#667085)}.sw dd{margin:2px 0 0;font-size:var(--font-size-body,14px);overflow-wrap:anywhere}
.sw .sw-link{display:inline-flex;align-items:center;gap:5px;margin-top:10px;padding:0;color:var(--ac);font-size:var(--font-size-body-compact,13px)}
.sw-actions{display:flex;gap:10px;flex-wrap:wrap}
.sw .sw-btn{display:inline-flex;align-items:center;gap:8px;padding:10px 22px;border-radius:7px;background:var(--ac);border:1px solid var(--ac);color:#fff;font-weight:600}
.sw .sw-btn.ghost{background:transparent;color:var(--ac)}
.sw-msg{color:var(--accent-green,#087f5b)}.sw-msg.err{color:var(--accent-red,#d92d20)}
@container (max-width:720px){.sw-step{grid-template-columns:30px minmax(0,1fr);column-gap:8px}.sw .sw-ball{width:30px;height:30px}.sw-step::before{left:13px;top:38px}.sw-head small{display:none}.sw .sw-head{padding:12px;gap:8px}.sw-body{padding:12px}}
@media(max-width:600px){.sw{padding:8px}}
`;