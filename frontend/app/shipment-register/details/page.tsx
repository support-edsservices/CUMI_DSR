// File: frontend/app/shipment-register/details/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays, Check, ChevronRight, Download, FileText, IndianRupee, Package, Pencil, Printer, Receipt, Search,
  Ship, ShieldCheck, ShoppingCart, TrainFront, Truck, Plane,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import { TABLES } from '../schema';

type Row = Record<string, any>;
type Data = Record<string, Row[]>;

const API = `${BASE_URL}/api/register`;
const TABS = ['Overview', 'Documents', 'Invoices', 'Charges', 'Payments', 'History'];
const MODE_ICONS: Record<string, typeof Ship> = { Sea: Ship, Air: Plane, Road: Truck, Train: TrainFront, Courier: Package };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const num = (v: unknown) => Number(v) || 0;
const day = (v: unknown) => {
  if (!v) return '';
  const [y, m, d] = String(v).slice(0, 10).split('-');
  return `${d}-${MONTHS[Number(m) - 1]}-${y}`;
};
const time = (d: string) => Date.parse(d.replace(/-/g, ' '));
const whole = (n: number) => Math.round(n).toLocaleString('en-IN');

// Own drawing of the vehicle(s) for the shipment mode; shows ship and plane until a mode is chosen
function ModeArt({ mode }: { mode: string }) {
  const wheel = (x: number) => <circle key={x} cx={x} cy="88" r="8" fill="#14213d" stroke="#fff" strokeWidth="3" />;
  return (
    <svg className="sd-art" viewBox="0 0 260 110" role="img" aria-label={`${mode || 'Sea and air'} shipment`}>
      {(mode === 'Sea' || !mode) && (
        <g>
          {['#e5533d', '#1a73e8', '#f59e0b', '#10b981', '#1a73e8'].map((c, i) => <rect key={i} x={92 + i * 24} y={i % 2 ? 44 : 52} width="22" height={i % 2 ? 28 : 20} fill={c} />)}
          <path d="M60 70h190l-18 26H82z" fill="#0b2559" />
          <rect x="66" y="42" width="20" height="28" fill="#fff" stroke="#0b2559" />
          <path d="M40 100q14-8 28 0t28 0t28 0t28 0t28 0t28 0t28 0" fill="none" stroke="#1a73e8" strokeWidth="3" />
        </g>
      )}
      {(mode === 'Air' || !mode) && (
        <path transform={mode ? 'translate(60 14) scale(1.5)' : 'translate(4 0) scale(.75)'} fill="#1a73e8" d="M4 30l8-3 14 6 22-3L30 6l9-2 34 22 24-3c9-1 11 9 2 11L45 45 22 43z" />
      )}
      {(mode === 'Road' || mode === 'Courier') && (
        <g>
          <rect x="60" y="30" width="120" height="52" rx="4" fill={mode === 'Road' ? '#1a73e8' : '#7c4dcc'} />
          <path d="M184 46h34l22 22v14h-56z" fill="#0b2559" />
          {[88, 114, 214].map(wheel)}
        </g>
      )}
      {mode === 'Train' && (
        <g>
          {[30, 100].map((x) => <rect key={x} x={x} y="40" width="64" height="40" rx="4" fill="#10b981" />)}
          <path d="M170 30h44q34 8 36 50h-80z" fill="#0b2559" />
          {[46, 78, 116, 148, 188, 228].map(wheel)}
          <path d="M20 99h235" stroke="#6b4f3a" strokeWidth="3" />
        </g>
      )}
    </svg>
  );
}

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
  const Icon = MODE_ICONS[mode] ?? Ship;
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
        {tab !== 'Charges'
          ? <button type="button" className="sd-link" onClick={() => setTab('Charges')}>View Details →</button>
          : <label className="sd-muted">₹ per USD <input type="number" min={0} step="0.01" value={typedRate || poRate || ''} onChange={(e) => setTypedRate(e.target.value)} /></label>}
      </h2>
      <table>
        <thead><tr><th>Charge Type</th><th>Amount (USD)</th><th>Amount (₹)</th></tr></thead>
        <tbody>{charges.filter(([, v], i) => tab === 'Charges' || v > 0 || i < 5).map(([name, v]) => <tr key={name}><td>{name}</td><td>{usd(v)}</td><td>{amount(v)}</td></tr>)}</tbody>
        <tfoot><tr><td>Total Charges</td><td>{usd(chargeTotal)}</td><td>{amount(chargeTotal)}</td></tr></tfoot>
      </table>
      {!rate && <p className="sd-muted">Enter ₹ per USD on the Charges tab to see USD.</p>}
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
    ['ETA', date('PurchaseOrder', 'ExpectedDateETA'), '#c026d3'], ['Delivery Due', date('PurchaseOrder', 'DeliveryDateETD'), '#64748b'],
  ];
  const history = [...steps.map((x) => [x.date, x.name]), [blDate, 'Bill of Lading Issued'], [date('CommercialInvoice', 'CommercialInvoiceDate'), 'Commercial Invoice Received'], [date('BankDetails', 'RemittanceDate'), 'Payment Remitted']]
    .filter(([d]) => d && d !== 'Arrived' && time(d) <= Date.now())
    .sort((a, b) => time(b[0]) - time(a[0]));
  const entry = `/shipment-register/entry?no=${encodeURIComponent(no)}`;

  // PO and invoice values, kept per currency, with ₹ where a rate is known
  const rateFor = (cur: string) => (cur === 'INR' ? 1 : num(rows('PurchaseOrder').find((p) => p.POCurrency === cur && num(p.ExchangeRate))?.ExchangeRate));
  const money = (section: string, value: string, currency: string): [string, string] => {
    const by = new Map<string, number>();
    rows(section).forEach((r) => num(r[value]) && by.set(r[currency] || '?', (by.get(r[currency] || '?') ?? 0) + num(r[value])));
    if (!by.size) return ['—', 'Not entered'];
    const parts = Array.from(by);
    const known = parts.every(([c]) => rateFor(c));
    return [parts.map(([c, v]) => `${c} ${whole(v)}`).join(' + '), known ? `₹ ${whole(parts.reduce((n, [c, v]) => n + v * rateFor(c), 0))}` : '₹ rate not entered'];
  };
  const [poValue, poInr] = money('PurchaseOrder', 'TotalPOValue', 'POCurrency');
  const [ciValue, ciInr] = money('CommercialInvoice', 'CommercialInvoiceValue', 'CommercialInvoiceCurrency');

  const today = new Date().setHours(0, 0, 0, 0);
  const daysTo = (d: string) => Math.round((time(d) - today) / 864e5);
  const due = rows('CommercialInvoice').map((r) => String(r.DueDateOfPayment ?? '').slice(0, 10)).filter(Boolean).sort()[0];
  const dueIn = due ? daysTo(day(due)) : null;
  const dueNote = !unpaid ? 'Paid' : dueIn === null ? 'No due date' : dueIn < 0 ? `Overdue by ${-dueIn} days` : `In ${dueIn} Days`;
  const eta = date('PurchaseOrder', 'ExpectedDateETA');
  const delivery = steps[5].date ? 'Delivered' : status === 'Arrived' ? 'Arrived' : !eta ? 'No ETA' : daysTo(eta) < 0 ? 'Delayed' : 'On Track';
  const duty = charges[0][1];
  const dutyPaid = duty > 0 && rows('BillOfEntry').filter((b) => num(b.DutyValue)).every((b) => b.PaidDate);

  const good = '#0f9d58';
  const warn = '#e8720c';
  const bad = '#d92d20';
  const tiles = [
    { label: 'PO Value', value: poValue, note: poInr, Ico: ShoppingCart, color: '#1a73e8' },
    { label: 'Invoice Value', value: ciValue, note: ciInr, Ico: FileText, color: '#1a73e8' },
    { label: 'Duty Paid', value: duty ? `₹ ${whole(duty)}` : '—', note: !duty ? 'Not entered' : dutyPaid ? 'Paid' : 'Pending', Ico: Receipt, color: '#e8720c', tone: dutyPaid ? good : warn },
    { label: 'Total Charges', value: chargeTotal ? `₹ ${whole(chargeTotal)}` : '—', note: chargeTotal ? 'Including duty' : 'Not entered', Ico: IndianRupee, color: '#0d9488' },
    { label: 'Payment Due', value: due ? day(due) : '—', note: dueNote, Ico: CalendarDays, color: '#e5484d', tone: !unpaid ? good : dueIn !== null && dueIn < 0 ? bad : warn },
    { label: 'Delivery Status', value: delivery, note: eta ? `ETA ${eta}` : 'Add the ETA', Ico: Truck, color: '#1a73e8', valueTone: delivery === 'Delayed' ? bad : good },
  ];

  const alerts = [
    unpaid && { title: dueIn === null ? 'Payment Pending' : dueIn < 0 ? `Payment Overdue by ${-dueIn} Days` : `Payment Due in ${dueIn} Days`, text: due ? day(due) : 'Due date not entered', color: bad },
    delivery === 'Delayed' && status !== 'At Port' && status !== 'Customs Clearance' && { title: 'ETA Passed', text: `Expected ${eta}`, color: warn },
    arrived && { title: 'Goods Arrived', text: [eta, all('Transport', 'PortOfDelivery')].filter(Boolean).join(' • '), color: '#1a73e8' },
    steps[2].date ? { title: 'BOE Filed Successfully', text: steps[2].date, color: good } : { title: 'Bill of Entry Pending', text: 'File the BOE', color: warn },
    !blNo && { title: 'BL Number Missing', text: 'Enter the BL / MAWB number', color: warn },
    steps[4].date && !steps[5].date && { title: 'GRN Pending', text: `Cleared ${steps[4].date}`, color: warn },
  ].filter(Boolean) as { title: string; text: string; color: string }[];

  const completed = steps.filter((x) => x.date).length;
  const pending = steps.filter((x, i) => !x.date && i < latest).length;
  const upcoming = steps.length - completed - pending;
  const percent = Math.round((completed / steps.length) * 100);

  // Search by shipment number, vendor or PO number
  const find = (text: string, exact: boolean) => {
    const q = text.trim().toLowerCase();
    if (!q) return;
    const match = list.find((x) => [x.ShipmentNo, x.Supplier, x.VendorName, x.PONumbers]
      .some((v) => (exact ? String(v ?? '').toLowerCase() === q : String(v ?? '').toLowerCase().includes(q))));
    if (match) setNo(match.ShipmentNo);
  };

  const exportCharges = () => {
    const csv = [['Charge Type', 'Amount (INR)'], ...charges, ['Total', chargeTotal]].map((r) => r.join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `charges-${no.replace(/[^\w-]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const docRows = (items: typeof documents) => items.map((d, i) => (
    <div key={i} className="sd-doc">
      <span><FileText size={16} /></span>
      <p><b>{decodeURIComponent(d.link.split('/').pop() ?? '').replace(/^[0-9a-f]{32}_/, '')}</b><small>{d.section}</small></p>
      <button type="button" aria-label="Download" onClick={() => download(d.link)}><Download size={16} /></button>
    </div>
  ));

  return (
    <main className="sd">
      <style>{CSS}</style>

      <div className="sd-hero">
        <div className="sd-search">
          <Search size={16} />
          <input list="sd-list" placeholder="Search by Shipment No., Vendor, or PO Number..." aria-label="Search shipments"
            onChange={(e) => find(e.target.value, true)} onKeyDown={(e) => e.key === 'Enter' && find(e.currentTarget.value, false)} />
          <datalist id="sd-list">{list.map((x) => <option key={x.ShipmentNo} value={x.ShipmentNo}>{x.Supplier} {x.PONumbers}</option>)}</datalist>
        </div>
        <p className="sd-crumb"><Link href="/">Dashboard</Link><ChevronRight size={13} /><Link href="/shipment-register/history">Shipments</Link><ChevronRight size={13} />{no}</p>
        <h1>Shipment Details - {no}<span className="sd-chip">{status === 'Arrived' ? 'Completed' : 'In Progress'}</span></h1>
        <p className="sd-sub"><b>{head.Category || '—'}</b> | Div : {head.Div || '—'} | Vendor : {all('PurchaseOrder', 'VendorName') || head.Supplier || '—'}</p>
        <ModeArt mode={mode} />
        <div className="sd-tools">
          <Link href={entry}><Pencil size={14} />Edit</Link>
          <button type="button" onClick={() => window.print()}><Printer size={14} />Print</button>
          <button type="button" title="Choose Save as PDF in the print window" onClick={() => window.print()}><Download size={14} />Download PDF</button>
          <details>
            <summary>Actions ▾</summary>
            <div>
              <Link href={entry}>Update shipment</Link>
              <Link href={`/shipment-register/lifecycle?no=${encodeURIComponent(no)}`}>View life cycle</Link>
              <button type="button" onClick={exportCharges}>Export charges (CSV)</button>
              <Link href="/alerts">All alerts</Link>
            </div>
          </details>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>{no ? 'Loading…' : 'No shipments to show yet.'}</p>}

      {data && (
        <>
          <div className="sd-kpis">
            {tiles.map(({ label, value, note, Ico, color, tone, valueTone }) => (
              <div key={label} className="sd-card">
                <span style={{ color }}><Ico size={20} /></span>
                <p><small>{label}</small><b style={{ color: valueTone }}>{value}</b><em style={{ color: tone }}>{note}</em></p>
              </div>
            ))}
          </div>

          <div className="sd-main">
            <div className="sd-card sd-left">
              <nav>{TABS.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</nav>
              {tab === 'Overview' && (
                <>
                  <h2 className="sd-mark">Shipment Lifecycle</h2>
                  <ol className="sd-steps">
                    {steps.map((x, i) => (
                      <li key={x.name} className={`${i === latest ? 'now' : x.date ? 'done' : ''}${i <= latest ? ' reached' : ''}`}>
                        <span>{x.date && i !== latest ? <Check size={16} /> : <x.Icon size={16} />}</span>
                        <b>{x.name}</b><small>{x.date || 'Pending'}</small>
                      </li>
                    ))}
                  </ol>
                  <div className="sd-split">
                    <section className="sd-box">
                      <h2>Shipment Information</h2>
                      <div className="sd-info">
                        {info.map((col, i) => <dl key={i}>{col.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>: {v || '—'}</dd></div>)}</dl>)}
                      </div>
                    </section>
                    <section className="sd-box">
                      <h2>Key Dates</h2>
                      {keyDates.map(([k, v, c]) => <p key={k} className="sd-date"><i style={{ background: c }} />{k}<b>{v || '—'}</b></p>)}
                    </section>
                  </div>
                </>
              )}
              {tab === 'Documents' && (documents.length ? docRows(documents) : <p className="sd-muted">No documents attached. <Link href={entry}>Upload one</Link></p>)}
              {tab === 'Invoices' && sections('ProformaInvoice', 'CommercialInvoice')}
              {tab === 'Charges' && chargeTable}
              {tab === 'Payments' && sections('PaymentBank', 'BankDetails', 'LetterOfCredit')}
              {tab === 'History' && history.map(([d, name]) => <p key={name} className="sd-date"><i style={{ background: '#1a73e8' }} />{name}<b>{d}</b></p>)}
            </div>

            <aside>
              <section className="sd-card">
                <h2>Alerts &amp; Notifications<Link href="/alerts">View All →</Link></h2>
                {alerts.slice(0, 4).map((a) => (
                  <Link key={a.title} href={entry} className="sd-alert" style={{ color: a.color }}>
                    <i /><span><b>{a.title}</b><small>{a.text}</small></span>
                  </Link>
                ))}
              </section>
              <section className="sd-card sd-grow">
                <h2>Shipment Progress</h2>
                <div className="sd-progress">
                  <div style={{ background: `conic-gradient(#10b981 ${percent}%, var(--border,#dde3f0) 0)` }}><p><b>{percent}%</b><small>Completed</small></p></div>
                  <ul>
                    <li><i style={{ background: '#10b981' }} />Completed<b>{completed}</b></li>
                    <li><i style={{ background: '#1a73e8' }} />Pending<b>{pending}</b></li>
                    <li><i style={{ background: '#c5cde0' }} />Upcoming<b>{upcoming}</b></li>
                  </ul>
                </div>
              </section>
            </aside>
          </div>

          <div className="sd-bottom">
            {tab !== 'Charges' && chargeTable}
            <section className="sd-card">
              <h2>Recent Activities</h2>
              <ol className="sd-timeline">{history.slice(0, 4).map(([d, name]) => <li key={name}><small>{d}</small><b>{name}</b></li>)}</ol>
              {!history.length && <p className="sd-muted">No activity yet.</p>}
            </section>
            <section className="sd-card">
              <h2>Related Documents<button type="button" className="sd-link" onClick={() => setTab('Documents')}>View All →</button></h2>
              {docRows(documents.slice(0, 4))}
              {!documents.length && <p className="sd-muted">No documents attached. <Link href={entry}>Upload one</Link></p>}
            </section>
          </div>
        </>
      )}
    </main>
  );
}

const CSS = `
.sd{width:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;font-size:var(--font-size-tiny);color:var(--text-primary,#14213d)}
.sd h1,.sd h2,.sd p,.sd dl,.sd ol,.sd ul,.sd dd{margin:0;padding:0;list-style:none}
.sd a{text-decoration:none;color:inherit}
.sd button{font:inherit;color:inherit;cursor:pointer}
.sd input{font:inherit;background:var(--bg-card,#fff)!important;color:var(--text-primary,#14213d)!important}
.sd small,.sd-muted,.sd dt{color:var(--text-secondary,#5b6785);font-size:var(--font-size-micro)}
.sd-card{min-width:0;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid var(--border,#dbe3f4);background:var(--bg-card,#fff);box-shadow:0 2px 8px rgba(21,101,224,.06)}
.sd h2{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:10px;font-size:var(--font-size-compact);font-weight:700}
.sd h2 a,.sd .sd-link{border:0;background:none;color:#1565e0;font-size:var(--font-size-micro);font-weight:700}
.sd-hero{position:relative;display:flex;flex-direction:column;gap:4px;padding:2px 0}
.sd-search{display:flex;align-items:center;gap:8px;width:min(440px,100%);padding:0 14px;border-radius:999px;border:1px solid var(--border,#dbe3f4);background:var(--bg-card,#fff)}
.sd-search input{flex:1;min-width:0;height:34px;border:0;outline:0}
.sd-search:focus-within{border-color:#1a73e8}
.sd-crumb{display:flex;align-items:center;gap:5px;margin-top:6px!important;font-size:var(--font-size-micro);color:var(--text-secondary,#5b6785)}
.sd h1{display:flex;align-items:center;flex-wrap:wrap;gap:12px;font-size:var(--font-size-metric);font-weight:800}
.sd-chip{padding:2px 12px;border-radius:999px;font-size:var(--font-size-micro);color:#0f7a45;background:#dcf7e8}
.sd-art{position:absolute;right:0;top:-6px;width:240px;height:90px;pointer-events:none}
.sd-tools{position:absolute;right:0;bottom:0;display:flex;gap:6px}
.sd-tools>a,.sd-tools>button,.sd summary{display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:7px;border:1px solid var(--border,#dbe3f4);background:var(--bg-card,#fff);font-weight:700;font-size:var(--font-size-micro);cursor:pointer;list-style:none}
.sd details{position:relative}
.sd summary{background:#1a73e8;border-color:#1a73e8;color:#fff}
.sd details>div{position:absolute;right:0;top:calc(100% + 4px);z-index:5;display:flex;flex-direction:column;width:190px;padding:5px;border-radius:9px;border:1px solid var(--border,#dbe3f4);background:var(--bg-card,#fff);box-shadow:0 8px 24px rgba(10,30,80,.18)}
.sd details>div>*{padding:8px 10px;border:0;background:none;text-align:left;border-radius:6px}
.sd details>div>*:hover{background:var(--bg-secondary,#eef4ff)}
.sd-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
.sd-kpis>div{display:flex;gap:10px;align-items:flex-start;padding:10px}
.sd-kpis>div>span{display:flex;flex:none;padding:8px;border-radius:50%;background:color-mix(in srgb,currentColor 12%,transparent)}
.sd-kpis p{display:flex;flex-direction:column;min-width:0}
.sd-kpis b{font-size:var(--font-size-heading);overflow-wrap:anywhere}
.sd-kpis em{font-style:normal;font-size:var(--font-size-micro);font-weight:600}
.sd-main{display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:10px}
.sd-main aside{display:flex;flex-direction:column;gap:10px;min-width:0}
.sd-grow{flex:1}
.sd nav{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid var(--border,#e3e9f6)}
.sd nav button{padding:6px 16px;border:0;border-radius:7px;background:var(--bg-secondary,#f1f5fd);font-weight:700;font-size:var(--font-size-micro)}
.sd nav button[aria-pressed=true]{background:#1a73e8;color:#fff}
.sd h2.sd-mark{justify-content:flex-start;border-left:4px solid #1a73e8;padding-left:8px}
.sd-steps{display:grid;grid-template-columns:repeat(6,1fr);text-align:center}
.sd ol.sd-steps{margin-bottom:12px}
.sd-steps li{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:var(--font-size-micro)}
.sd-steps li:not(:first-child)::before{content:'';position:absolute;top:15px;right:50%;width:100%;height:3px;background:var(--border,#d5dbe8)}
.sd-steps li.reached::before{background:#10b981}
.sd-steps span{position:relative;z-index:1;display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:var(--bg-secondary,#e4e9f2)}
.sd-steps .done span{background:#10b981;color:#fff}
.sd-steps .now span{background:#1a73e8;color:#fff;box-shadow:0 0 0 4px rgba(26,115,232,.25)}
.sd-split{display:grid;grid-template-columns:minmax(0,2fr) minmax(190px,1fr);gap:10px}
.sd-box{min-width:0;padding:10px 12px;border:1px solid var(--border,#e3e9f6);border-radius:9px}
.sd-info{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:0 16px}
.sd dl>div{display:grid;grid-template-columns:112px 1fr;gap:6px;padding:2px 0}
.sd dd{font-size:var(--font-size-micro);font-weight:600;overflow-wrap:anywhere}
.sd-date{display:flex;align-items:center;gap:8px;padding:7px 0!important;border-bottom:1px solid var(--border,#e9eef8);font-size:var(--font-size-micro)}
.sd-date i,.sd-progress li i{width:9px;height:9px;border-radius:50%;flex:none}
.sd-date b,.sd-progress li b{margin-left:auto}
.sd .sd-alert{display:flex;gap:9px;padding:8px;border-radius:8px;margin-bottom:4px}
.sd .sd-alert:first-of-type{background:color-mix(in srgb,currentColor 8%,transparent)}
.sd-alert i{flex:none;width:10px;height:10px;margin-top:4px;border-radius:50%;background:currentColor}
.sd-alert span{display:flex;flex-direction:column}
.sd-progress{display:flex;align-items:center;gap:12px}
.sd-progress>div{flex:none;display:flex;align-items:center;justify-content:center;width:108px;height:108px;border-radius:50%}
.sd-progress p{display:flex;flex-direction:column;align-items:center;justify-content:center;width:80px;height:80px;border-radius:50%;background:var(--bg-card,#fff)}
.sd-progress p b{font-size:var(--font-size-metric-large)}
.sd-progress ul{flex:1;font-size:var(--font-size-micro)}
.sd-progress li{display:flex;align-items:center;gap:6px;padding:4px 0}
.sd-bottom{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:10px}
.sd table{width:100%;border-collapse:collapse;font-size:var(--font-size-micro)}
.sd th,.sd td{padding:4px 8px;text-align:right;border:1px solid var(--border,#e3e8f2)}
.sd th:first-child,.sd td:first-child{text-align:left}
.sd thead,.sd tfoot{font-weight:700;background:var(--bg-secondary,#eaf1fd)}
.sd tfoot td{color:#1565e0}
.sd h2 input{width:90px;padding:3px 8px;border-radius:6px;border:1px solid var(--border,#d5dbe8)}
.sd ol.sd-timeline li{position:relative;display:flex;flex-direction:column;padding:0 0 10px 22px}
.sd-timeline li::before{content:'';position:absolute;left:0;top:3px;width:10px;height:10px;border-radius:50%;background:#1a73e8}
.sd-timeline li:not(:last-child)::after{content:'';position:absolute;left:4px;top:15px;bottom:0;width:2px;background:var(--border,#d5dbe8)}
.sd-doc{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--border,#e9eef8)}
.sd-doc>span{display:flex;padding:6px;border-radius:7px;color:#d92d20;background:rgba(217,45,32,.1)}
.sd .sd-doc p{display:flex;flex-direction:column;flex:1;min-width:0;overflow-wrap:anywhere;font-size:var(--font-size-micro)}
.sd-doc button{border:0;background:none;color:#1565e0}
.sd .sd-card .sd-card{box-shadow:none}
@media(max-width:1150px){.sd-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.sd-main{grid-template-columns:1fr}.sd-art{display:none}.sd-tools{position:static;flex-wrap:wrap}}
@media(max-width:700px){.sd-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.sd-split{grid-template-columns:1fr}.sd-steps{grid-template-columns:repeat(3,1fr);gap:12px 0}.sd-steps li::before{display:none}}
@media print{body *{visibility:hidden}.sd,.sd *{visibility:visible}.sd{position:absolute;left:0;top:0}.sd-tools,.sd-search,.sd nav{display:none}}
`;