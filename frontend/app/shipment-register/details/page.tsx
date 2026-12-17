// File: frontend/app/shipment-register/details/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Download, FileText, Package, Pencil, Plane, Printer, RefreshCw, Ship, ShieldCheck, ShoppingCart, TrainFront, Truck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import { TABLES } from '../schema';

type Row = Record<string, any>;
type Data = Record<string, Row[]>;

const API = `${BASE_URL}/api/register`;
const TABS = ['Overview', 'Documents', 'Invoices', 'Charges', 'Payments', 'History'];
// Each mode has its own picture: icon, sky and ground colours
const MODES: Record<string, { Icon: typeof Ship; sky: string; ground: string }> = {
  Sea: { Icon: Ship, sky: '#bfe3ff', ground: '#1565c0' },
  Air: { Icon: Plane, sky: '#7cc4fa', ground: '#e8f4ff' },
  Road: { Icon: Truck, sky: '#ffe8c2', ground: '#4b5563' },
  Train: { Icon: TrainFront, sky: '#d9f2e3', ground: '#6b4f3a' },
  Courier: { Icon: Package, sky: '#eadcff', ground: '#6d4bb5' },
};

const num = (v: unknown) => Number(v) || 0;
const day = (v: unknown) => (v ? new Date(`${String(v).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-') : '');
const amount = (n: number) => (n ? n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—');

export default function ShipmentDetailsPage() {
  const { fetchWithAuth } = useAuth();
  const [list, setList] = useState<Row[]>([]);
  const [no, setNo] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState('Overview');
  const [error, setError] = useState('');
  const [typedRate, setTypedRate] = useState('');

  const get = async (url: string) => {
    const res = await fetchWithAuth(url);
    if (!res.ok) throw new Error();
    return res;
  };

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('no') ?? '';
    get(API).then((r) => r.json())
      .then((rows: Row[]) => { setList(rows); setNo(asked || rows[0]?.ShipmentNo || ''); })
      .catch(() => setError('Could not load shipments. Reload the page to try again.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!no) return;
    let current = true;
    setData(null); setError(''); setTypedRate('');
    window.history.replaceState(null, '', `?no=${encodeURIComponent(no)}`);
    get(`${API}/${encodeURIComponent(no)}`).then((r) => r.json())
      .then((d: Data) => current && setData(d))
      .catch(() => current && setError(`Could not load shipment ${no}.`));
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [no]);

  const rows = (s: string) => data?.[s] ?? [];
  const all = (s: string, k: string) => Array.from(new Set(rows(s).map((r) => r[k]).filter(Boolean))).join(', ');
  const date = (s: string, k: string) => day(rows(s).map((r) => r[k]).filter(Boolean).map(String).sort()[0]);
  const total = (s: string, k: string) => rows(s).reduce((n, r) => n + num(r[k]), 0);

  const head = rows('Shipment')[0] ?? {};
  const mode = all('Transport', 'ShipmentMode').split(', ')[0];
  const { Icon, sky, ground } = MODES[mode] ?? MODES.Courier;
  const status = head.Status || 'Pending Shipment';
  const blNo = all('Transport', 'BLNo') || all('Transport', 'BL_MAWBNo');
  const blDate = date('Transport', 'BLDate') || date('Transport', 'BL_MAWBDate');

  const arrived = ['At Port', 'Customs Clearance', 'Arrived'].includes(status);
  const steps = [
    { name: 'PO Created', Icon: ShoppingCart, date: date('PurchaseOrder', 'POCreatedDate') },
    { name: 'Proforma Invoice', Icon: FileText, date: date('ProformaInvoice', 'ProformaInvoiceDate') },
    { name: 'BOE Filed', Icon: FileText, date: date('BillOfEntry', 'BOEDate') },
    { name: 'Goods Arrived', Icon, date: arrived ? date('PurchaseOrder', 'ExpectedDateETA') || 'Arrived' : '' },
    { name: 'Clearance', Icon: ShieldCheck, date: date('GRNDocuments', 'CargoClearanceDate') },
    { name: 'Delivery', Icon: Truck, date: date('GRNDocuments', 'GRNDate') },
  ];
  const latest = steps.reduce((last, s, i) => (s.date ? i : last), -1);

  // Charges are entered in ₹. USD needs a rate: from a USD purchase order, or typed in.
  const poRate = rows('PurchaseOrder').find((p) => p.POCurrency === 'USD' && num(p.ExchangeRate))?.ExchangeRate;
  const rate = num(typedRate || poRate);
  const charges: [string, number][] = [
    ['Import Duty', total('BillOfEntry', 'DutyValue') || total('CHAAgent', 'ImportDutyCharges')],
    ['CFS/AAI Charges', total('CHAAgent', 'CFS_AAICharges')],
    ['Clearing Charges', total('CHAAgent', 'ClearingCharges')],
    ['Delivery Order Charges', total('CHAAgent', 'DeliveryOrderCharges')],
    ['Import Freight Charges', total('Freight', 'ImportFreightCharges')],
    ['Local Transport Charges', total('CHAAgent', 'LocalTransportCharges')],
    ['Storage', total('CHAAgent', 'Storage')],
    ['Demurrage', total('CHAAgent', 'Demurrage')],
    ['Detention', total('CHAAgent', 'Detention')],
    ['LC Charges', total('LetterOfCredit', 'LCOpeningCharges') + total('LetterOfCredit', 'AmendmentCharges')],
  ];
  const chargeTotal = charges.reduce((n, [, v]) => n + v, 0);
  const usd = (n: number) => (rate ? amount(n / rate) : '—');

  const unpaid = rows('PurchaseOrder').some((p) => !['Paid', 'Sample'].includes(p.PaymentStatus)) && !rows('BankDetails').some((b) => b.RemittanceDate);
  const todo = [
    !rows('PurchaseOrder').length && 'Add the purchase order',
    !blNo && 'Enter the BL / MAWB number',
    !rows('BillOfEntry').some((b) => b.BOENumber) && 'File the Bill of Entry',
    unpaid && `Payment is pending${date('CommercialInvoice', 'DueDateOfPayment') ? `, due ${date('CommercialInvoice', 'DueDateOfPayment')}` : ''}`,
    arrived && !steps[4].date && 'Record cargo clearance',
    steps[4].date && !steps[5].date && 'Create the GRN',
    rows('GRNDocuments').some((g) => g.SupplierOrigInvoiceReceipt !== 'YES') && 'Collect the original supplier invoice',
  ].filter(Boolean) as string[];

  const documents = TABLES.flatMap((t) => rows(t.name).flatMap((r) =>
    t.fields.filter((f) => f.type === 'f' && r[f.key]).map((f) => ({ section: t.title, label: f.label, link: String(r[f.key]) }))));

  // Uploaded files need the login token, so fetch them and then save
  const download = async (link: string) => {
    const path = link.split('/api/register/attachments/')[1];
    if (!path) { window.open(link, '_blank', 'noopener'); return; }
    try {
      const url = URL.createObjectURL(await (await get(`${API}/attachments/${path}`)).blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = decodeURIComponent(path.split('/').pop()!).replace(/^[0-9a-f]{32}_/, '');
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Could not download that document.');
    }
  };

  // All filled values of one or more register sections, as cards
  const sections = (...names: string[]) => names.map((name) => {
    const t = TABLES.find((x) => x.name === name)!;
    return (
      <section key={name} className="sd-card">
        <h2>{t.title}</h2>
        {!rows(name).length && <p className="sd-muted">Nothing entered yet.</p>}
        {rows(name).map((r, i) => (
          <dl key={i}>
            {t.fields.filter((f) => f.type !== 'f').map((f) => (
              <div key={f.key}><dt>{f.label}</dt><dd>{(f.type === 'd' ? day(r[f.key]) : f.type === 'c' ? (num(r[f.key]) ? 'Yes' : 'No') : r[f.key]) || '—'}</dd></div>
            ))}
          </dl>
        ))}
      </section>
    );
  });

  const chargeTable = (
    <section className="sd-card">
      <h2>Import Charges Breakdown
        {tab === 'Overview'
          ? <button type="button" className="sd-link" onClick={() => setTab('Charges')}>View Details →</button>
          : <label className="sd-muted">₹ per USD <input type="number" min={0} step="0.01" value={typedRate || poRate || ''} onChange={(e) => setTypedRate(e.target.value)} /></label>}
      </h2>
      <table>
        <thead><tr><th>Charge Type</th><th>Amount (USD)</th><th>Amount (₹)</th></tr></thead>
        <tbody>{charges.map(([name, v]) => <tr key={name}><td>{name}</td><td>{usd(v)}</td><td>{amount(v)}</td></tr>)}</tbody>
        <tfoot><tr><td>Total Charges</td><td>{usd(chargeTotal)}</td><td>{amount(chargeTotal)}</td></tr></tfoot>
      </table>
      {!rate && <p className="sd-muted">Open the Charges tab and enter ₹ per USD to see USD amounts.</p>}
    </section>
  );

  const info: [string, string][][] = [
    [['Shipment No.', no], ['Category', head.Category], ['Div', head.Div], ['PO Number', all('PurchaseOrder', 'PONumber')], ['PO Date', date('PurchaseOrder', 'POCreatedDate')],
      ['Vendor', all('PurchaseOrder', 'VendorName') || head.Supplier], ['Country of Origin', all('PurchaseOrder', 'CountryOfOrigin')], ['PO Currency', all('PurchaseOrder', 'POCurrency')], ['Payment Terms', all('PurchaseOrder', 'PaymentTerms')]],
    [['Inco Terms', all('PurchaseOrder', 'IncoTerms').includes('/') ? 'See Documents' : all('PurchaseOrder', 'IncoTerms')], ['Vessel / Flight', all('Transport', 'VesselFlightName')], ['Port of Origin', all('Transport', 'PortOfDispatch')], ['Port of Delivery', all('Transport', 'PortOfDelivery')],
      ['Shipment Mode', mode], ['Freight Forwarder', all('Transport', 'FreightForwarderName')], ['BL No.', blNo], ['BL Date', blDate]],
  ];
  const keyDates = [
    ['PO Date', steps[0].date, '#1a73e8'], ['PI Date', steps[1].date, '#10b981'], ['CI Date', date('CommercialInvoice', 'CommercialInvoiceDate'), '#f59e0b'],
    ['ETD', date('PurchaseOrder', 'DeliveryDateETD'), '#06b6d4'], ['ETA', date('PurchaseOrder', 'ExpectedDateETA'), '#c026d3'], ['Payment Due', date('CommercialInvoice', 'DueDateOfPayment'), '#64748b'],
  ];
  const history = [...steps.map((s) => [s.date, s.name]), [blDate, 'Bill of Lading'], [date('CommercialInvoice', 'CommercialInvoiceDate'), 'Commercial Invoice'], [date('BankDetails', 'RemittanceDate'), 'Remittance']]
    .filter(([d]) => d && d !== 'Arrived')
    .sort((a, b) => Date.parse(a[0].replace(/-/g, ' ')) - Date.parse(b[0].replace(/-/g, ' ')));
  const entry = `/shipment-register/entry?no=${encodeURIComponent(no)}`;

  return (
    <main className="sd">
      <style>{CSS}</style>
      <header>
        <h1>Shipment details</h1>
        <select aria-label="Shipment" value={no} onChange={(e) => setNo(e.target.value)}>
          {list.map((s) => <option key={s.ShipmentNo} value={s.ShipmentNo}>{s.ShipmentNo} – {s.Supplier || 'No supplier'}</option>)}
        </select>
      </header>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>{no ? 'Loading…' : 'No shipments to show yet.'}</p>}

      {data && (
        <>
          <div className="sd-scene" style={{ background: `linear-gradient(${sky} 68%, ${ground} 68%)` }}>
            <div><b>{mode ? `${mode} shipment` : 'Mode not entered'}</b><span>{all('Transport', 'PortOfDispatch') || 'Origin'} → {all('Transport', 'PortOfDelivery') || 'Destination'}</span><em>{status}</em></div>
            <span className="sd-vehicle" style={{ color: mode === 'Air' ? '#0b2559' : ground }}><Icon size={96} strokeWidth={1.4} /></span>
          </div>

          <nav>{TABS.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</nav>

          {tab === 'Overview' && (
            <>
              <section className="sd-card">
                <h2>Shipment Lifecycle</h2>
                <ol className="sd-steps">
                  {steps.map((s, i) => (
                    <li key={s.name} className={i === latest ? 'now' : s.date ? 'done' : ''}>
                      <span>{s.date && i !== latest ? <Check size={20} /> : <s.Icon size={20} />}</span>
                      <b>{s.name}</b><small>{s.date || 'Pending'}</small>
                    </li>
                  ))}
                </ol>
              </section>
              <div className="sd-grid">
                <section className="sd-card wide">
                  <h2>Shipment Information</h2>
                  <div className="sd-info">
                    {info.map((col, i) => <dl key={i}>{col.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>)}</dl>)}
                  </div>
                </section>
                <section className="sd-card">
                  <h2>Key Dates</h2>
                  {keyDates.map(([k, v, c]) => <p key={k} className="sd-date"><i style={{ background: c }} />{k}<b>{v || '—'}</b></p>)}
                </section>
              </div>
              <div className="sd-grid">
                <div className="wide">{chargeTable}</div>
                <section className="sd-card">
                  <h2>Important Actions</h2>
                  {todo.length
                    ? todo.map((t) => <Link key={t} href={entry} className="sd-todo">{t}<span>→</span></Link>)
                    : <p className="sd-muted">Nothing pending.</p>}
                  <div className="sd-actions">
                    <Link href={entry}><Pencil size={15} />Update</Link>
                    <Link href={`/shipment-register/lifecycle?no=${encodeURIComponent(no)}`}><RefreshCw size={15} />Life cycle</Link>
                    <button type="button" onClick={() => setTab('Documents')}><Download size={15} />Documents</button>
                    <button type="button" onClick={() => window.print()}><Printer size={15} />Print</button>
                  </div>
                </section>
              </div>
            </>
          )}
          {tab === 'Documents' && (
            <section className="sd-card">
              <h2>Documents</h2>
              {!documents.length && <p className="sd-muted">No documents attached. <Link href={entry}>Upload from the entry page</Link></p>}
              {documents.map((d, i) => (
                <button key={i} type="button" className="sd-todo" onClick={() => download(d.link)}>{d.section}: {d.label}<Download size={16} /></button>
              ))}
            </section>
          )}
          {tab === 'Invoices' && sections('ProformaInvoice', 'CommercialInvoice')}
          {tab === 'Charges' && chargeTable}
          {tab === 'Payments' && sections('PaymentBank', 'BankDetails', 'LetterOfCredit')}
          {tab === 'History' && (
            <section className="sd-card">
              <h2>History</h2>
              {history.map(([d, name]) => <p key={name} className="sd-date"><i style={{ background: '#1a73e8' }} />{name}<b>{d}</b></p>)}
              {!history.length && <p className="sd-muted">No dated events yet.</p>}
            </section>
          )}
        </>
      )}
    </main>
  );
}

const CSS = `
.sd{width:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;color:var(--text-primary,#14213d)}
.sd header,.sd h2{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
.sd h1{margin:0;font-size:20px}
.sd h2{margin:0 0 12px;font-size:16px}
.sd button{font:inherit;color:inherit;cursor:pointer}
.sd select,.sd input{font:inherit;padding:6px 10px;border-radius:8px;border:1px solid var(--border,#d5dbe8)!important;background:var(--bg-card,#fff)!important;color:var(--text-primary,#14213d)!important;max-width:100%}
.sd input{width:100px}
.sd-scene{position:relative;height:170px;border-radius:14px;overflow:hidden;color:#0b2559}
.sd-scene div{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:18px 22px}
.sd-scene b{font-size:24px}
.sd-scene em{font-style:normal;font-weight:700;font-size:12px;padding:3px 12px;border-radius:999px;background:#fff}
.sd-vehicle{position:absolute;right:8%;bottom:40px;display:flex;padding:8px 14px;border-radius:20px;background:rgba(255,255,255,.9);animation:sd-bob 2.4s ease-in-out infinite}
@keyframes sd-bob{50%{transform:translateY(-8px)}}
@media(prefers-reduced-motion:reduce){.sd-vehicle{animation:none}}
.sd nav{display:flex;flex-wrap:wrap;gap:8px}
.sd nav button{padding:8px 18px;border-radius:9px;font-weight:700;border:1px solid var(--border,#d5dbe8);background:var(--bg-card,#fff)}
.sd nav button[aria-pressed=true]{background:#1a73e8;border-color:#1a73e8;color:#fff}
.sd-card{min-width:0;padding:14px 18px;border-radius:12px;border:1px solid var(--border,#d5dbe8);background:var(--bg-card,#fff)}
.sd-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:12px;align-items:stretch}
.sd-grid>div.wide>section{height:100%;box-sizing:border-box}
.sd-steps{display:grid;grid-template-columns:repeat(6,1fr);list-style:none;margin:0;padding:0;text-align:center}
.sd-steps li{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:13px}
.sd-steps li:not(:first-child)::before{content:'';position:absolute;top:19px;right:50%;width:100%;height:3px;background:var(--border,#d5dbe8)}
.sd-steps li.done::before,.sd-steps li.now::before{background:#10b981}
.sd-steps span{position:relative;display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:var(--bg-secondary,#e4e9f2)}
.sd-steps .done span{background:#10b981;color:#fff}
.sd-steps .now span{background:#1a73e8;color:#fff;box-shadow:0 0 0 5px rgba(26,115,232,.25)}
.sd small,.sd-muted,.sd dt{color:var(--text-secondary,#667085)}
.sd-info{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:0 28px}
.sd dl{margin:0 0 10px}
.sd dl>div{display:grid;grid-template-columns:140px 1fr;gap:8px;padding:4px 0;font-size:13px}
.sd dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.sd-date{display:flex;align-items:center;gap:10px;margin:0;padding:8px 0;border-bottom:1px solid var(--border,#e3e8f2);font-size:13px}
.sd-date i{width:10px;height:10px;border-radius:50%}
.sd-date b{margin-left:auto}
.sd table{width:100%;border-collapse:collapse;font-size:13px}
.sd th,.sd td{padding:7px 10px;text-align:right;border:1px solid var(--border,#e3e8f2)}
.sd th:first-child,.sd td:first-child{text-align:left}
.sd thead,.sd tfoot{font-weight:700;background:var(--bg-secondary,#eaf1fd)}
.sd tfoot td{color:var(--accent-blue,#1565e0)}
.sd .sd-link{border:0;background:none;color:var(--accent-blue,#1565e0);font-weight:700}
.sd .sd-todo{display:flex;justify-content:space-between;align-items:center;width:100%;box-sizing:border-box;margin-bottom:8px;padding:9px 12px;border:0;border-left:4px solid #f59e0b;border-radius:8px;background:var(--bg-secondary,#f3f6fb);color:inherit;text-decoration:none;text-align:left;font-size:13px;font-weight:600}
.sd-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.sd-actions a,.sd .sd-actions button{display:flex;justify-content:center;align-items:center;gap:6px;padding:9px;border:0;border-radius:8px;background:#0365ce;color:#fff;font-weight:700;font-size:13px;text-decoration:none}
@media(max-width:900px){.sd-grid{grid-template-columns:1fr}.sd-steps{grid-template-columns:repeat(3,1fr);gap:14px 0}.sd-steps li::before{display:none}}
`;