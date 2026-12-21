// File: frontend/app/shipment-register/details/page.tsx
'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Award, CalendarDays, Check, ChevronRight, Clock, Download, FileText, IndianRupee, Package, Paperclip, Pencil, Printer, Receipt, Search,
  Ship, ShieldCheck, ShoppingCart, Ticket, TrainFront, Truck, Plane, UserCheck, Upload,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCurrency } from '@/context/CurrencyContext';
import { BASE_URL } from '@/data/ENUM';
import type { MasterEntry } from '@/data/masterData';
import { TABLES } from '../schema';
import { computeDueDate, ruleFromMaster } from '../paymentDue';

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

const amount = (n: number) => (n ? n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—');

// Small hand-drawn illustrations for the charges cards - flat shapes, no external assets.
const IllustrationLC = () => (
  <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
    <rect x="14" y="8" width="36" height="46" rx="4" fill="#bfdbfe" />
    <rect x="20" y="17" width="24" height="3" rx="1.5" fill="#1d4ed8" />
    <rect x="20" y="25" width="24" height="3" rx="1.5" fill="#3b82f6" />
    <rect x="20" y="33" width="16" height="3" rx="1.5" fill="#3b82f6" />
    <circle cx="44" cy="46" r="13" fill="#16a34a" />
    <path d="M38 46l4 4 8-8" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const IllustrationShip = () => (
  <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
    <rect x="10" y="20" width="12" height="12" rx="2" fill="#bfdbfe" />
    <rect x="26" y="20" width="12" height="12" rx="2" fill="#93c5fd" />
    <rect x="42" y="20" width="12" height="12" rx="2" fill="#bfdbfe" />
    <path d="M6 34h52l-7 14H13z" fill="#1d4ed8" />
    <path d="M28 34V22h8v12" stroke="#1d4ed8" strokeWidth="2" fill="none" />
    <path d="M8 50c4 3 9 3 13 0s9-3 13 0 9 3 13 0 9-3 9-3" stroke="#60a5fa" strokeWidth="2.5" fill="none" strokeLinecap="round" />
  </svg>
);
const IllustrationEPCG = () => (
  <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
    <circle cx="32" cy="26" r="18" fill="#fde68a" />
    <circle cx="32" cy="26" r="12" fill="#f59e0b" />
    <path d="M32 19l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="#fff" />
    <path d="M24 38l-6 16 8-3 4 7 6-16z" fill="#d97706" />
    <path d="M40 38l6 16-8-3-4 7-6-16z" fill="#b45309" />
  </svg>
);
const IllustrationScrip = () => (
  <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
    <rect x="12" y="10" width="40" height="40" rx="5" fill="#ddd6fe" />
    <rect x="19" y="19" width="26" height="3" rx="1.5" fill="#7c3aed" />
    <rect x="19" y="27" width="26" height="3" rx="1.5" fill="#8b5cf6" />
    <rect x="19" y="35" width="18" height="3" rx="1.5" fill="#8b5cf6" />
    <circle cx="44" cy="46" r="11" fill="#7c3aed" />
    <path d="M40 46l2.5 3 5-6" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const IllustrationCHA = () => (
  <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
    <path d="M32 6l20 7v14c0 14-8.5 23-20 27-11.5-4-20-13-20-27V13z" fill="#bfdbfe" />
    <path d="M32 10l16 5.6V27c0 11.3-6.8 18.6-16 21.9-9.2-3.3-16-10.6-16-21.9V15.6z" fill="#1565e0" />
    <circle cx="32" cy="24" r="6.5" fill="#fff" />
    <path d="M20 42c2.5-6 7-9 12-9s9.5 3 12 9" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
  </svg>
);

export default function ShipmentDetailsPage() {
  const { fetchWithAuth } = useAuth();
  const { currency, rateFor: globalRateFor, formatFull } = useCurrency();
  const [list, setList] = useState<Row[]>([]);
  const [no, setNo] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState('Overview');
  const [error, setError] = useState('');
  const [typedRate, setTypedRate] = useState('');
  const [miss, setMiss] = useState(false);
  const [paymentTerms, setPaymentTerms] = useState<MasterEntry[]>([]);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const scrollingRef = useRef(false);

  const get = async (url: string) => {
    const res = await fetchWithAuth(url);
    if (!res.ok) throw new Error();
    return res;
  };

  // The nav is a set of anchors into one long page, not separate hidden panels.
  const scrollToSection = (id: string) => {
    setTab(id);
    scrollingRef.current = true;
    sectionRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => { scrollingRef.current = false; }, 700);
  };

  useEffect(() => {
    if (!data) return;
    const elements = TABS.map((id) => sectionRefs.current[id]).filter((el): el is HTMLElement => !!el);
    if (!elements.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (scrollingRef.current) return;
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) setTab(visible[0].target.id);
      },
      { rootMargin: '-15% 0px -70% 0px', threshold: 0 }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [data]);

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('no') ?? '';
    get(API).then((r) => r.json())
      .then((rows: Row[]) => { setList(rows); setNo(asked || rows[0]?.ShipmentNo || ''); })
      .catch(() => setError('Could not load shipments. Reload the page to try again.'));
    get(`${BASE_URL}/api/masters/payment-terms`).then((r) => r.json())
      .then((entries: MasterEntry[]) => setPaymentTerms(entries))
      .catch(() => {});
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
    { name: 'Clearance', Icon: Clock, date: date('GRNDocuments', 'CargoClearanceDate') },
    { name: 'Delivery', Icon: Truck, date: date('GRNDocuments', 'GRNDate') },
  ];
  const latest = steps.reduce((last, s, i) => (s.date ? i : last), -1);

  // Charges are entered in ₹. USD needs a rate: from a USD purchase order, CurrencyMaster, or typed in.
  const poRate = rows('PurchaseOrder').find((p) => p.POCurrency === 'USD' && num(p.ExchangeRate))?.ExchangeRate;
  const targetCurrency = currency === 'INR' ? 'USD' : currency;
  const rate = currency === 'INR' ? num(typedRate || poRate || globalRateFor('USD')) : globalRateFor(targetCurrency);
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
  const usd = (n: number) => (rate ? (currency === 'INR' ? amount(n / rate) : formatFull(n, 2)) : '—');

  const unpaid = rows('PurchaseOrder').some((p) => !['Paid', 'Sample'].includes(p.PaymentStatus)) && !rows('BankDetails').some((b) => b.RemittanceDate);
  const documents = TABLES.flatMap((t) => rows(t.name).flatMap((r) =>
    t.fields.filter((f) => f.type === 'f' && r[f.key]).map((f) => ({ table: t.name, section: t.title, label: f.label, link: String(r[f.key]) }))));
  // First attachment for a given register section, so a Shipment Information field can link to it.
  const docFor = (tableName: string) => documents.find((d) => d.table === tableName);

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
      <h2>Import Charges Breakdown (multi-currency)
        {currency === 'INR'
          ? <label className="sd-muted">₹ per USD <input type="number" min={0} step="0.01" value={typedRate || poRate || globalRateFor('USD') || ''} onChange={(e) => setTypedRate(e.target.value)} /></label>
          : <span className="sd-muted">1 {currency} = ₹ {rate}</span>}
      </h2>
      <table>
        <thead><tr><th>Charge Type</th><th>Amount ({targetCurrency})</th><th>Amount (₹)</th></tr></thead>
        <tbody>{charges.map(([name, v]) => <tr key={name}><td>{name}</td><td>{usd(v)}</td><td>{amount(v)}</td></tr>)}</tbody>
        <tfoot><tr><td>Total Charges</td><td>{usd(chargeTotal)}</td><td>{amount(chargeTotal)}</td></tr></tfoot>
      </table>
      {!rate && <p className="sd-muted">Enter ₹ per USD above to see USD.</p>}
    </section>
  );

  const incoTermsRaw = all('PurchaseOrder', 'IncoTerms');
  const incoTermsIsFile = incoTermsRaw.includes('/');
  // [label, value, register table - adds a link icon when that table has an attachment]
  const info: [string, string, string?][][] = [
    [['Shipment No.', no, 'Shipment'], ['Category', head.Category, 'Shipment'], ['Div', head.Div, 'Shipment'], ['Vendor', all('PurchaseOrder', 'VendorName'), 'PurchaseOrder']],
    [['PO Number', all('PurchaseOrder', 'PONumber'), 'PurchaseOrder'], ['PO Date', date('PurchaseOrder', 'POCreatedDate'), 'PurchaseOrder'], ['Country of Origin', all('PurchaseOrder', 'CountryOfOrigin'), 'PurchaseOrder'], ['PO Currency', all('PurchaseOrder', 'POCurrency'), 'PurchaseOrder']],
    [['Payment Terms', all('PurchaseOrder', 'PaymentTerms'), 'PurchaseOrder'], ['Inco Terms', incoTermsIsFile ? 'See document' : incoTermsRaw, incoTermsIsFile ? undefined : 'PurchaseOrder'], ['Shipment Mode', mode, 'Transport'], ['Freight Forwarder', all('Transport', 'FreightForwarderName'), 'Transport']],
    [['Vessel / Flight', all('Transport', 'VesselFlightName'), 'Transport'], ['Port of Origin', all('Transport', 'PortOfDispatch'), 'Transport'], ['Port of Delivery', all('Transport', 'PortOfDelivery'), 'Transport'], ['BL No.', blNo, 'Transport'], ['BL Date', blDate, 'Transport']],
  ];
  const keyDates = [
    ['PO Date', steps[0].date, '#1a73e8'], ['PI Date', steps[1].date, '#10b981'], ['CI Date', date('CommercialInvoice', 'CommercialInvoiceDate'), '#f59e0b'],
    ['ETA', date('PurchaseOrder', 'ExpectedDateETA'), '#c026d3'], ['Delivery Due', date('PurchaseOrder', 'DeliveryDateETD'), '#64748b'],
  ];
  const history = [...steps.map((x) => [x.date, x.name]), [blDate, 'Bill of Lading Issued'], [date('CommercialInvoice', 'CommercialInvoiceDate'), 'Commercial Invoice Received'], [date('BankDetails', 'RemittanceDate'), 'Payment Remitted']]
    .filter(([d]) => d && d !== 'Arrived' && time(d) <= Date.now())
    .sort((a, b) => time(b[0]) - time(a[0]));
  const entry = `/shipment-register/entry?no=${encodeURIComponent(no)}`;

  // PO and invoice values, kept per currency, with converted value where a rate is known
  const shipRates: Record<string, number> = {};
  for (const sr of rows('ShipmentCurrencyRate')) {
    const code = String(sr.CurrencyCode ?? '').trim().toUpperCase();
    if (code && num(sr.RateINR) > 0) shipRates[code] = num(sr.RateINR);
  }
  const rateFor = (cur: string) => {
    const upper = cur.trim().toUpperCase();
    return upper === 'INR'
      ? 1
      : (num(rows('PurchaseOrder').find((p) => String(p.POCurrency ?? '').trim().toUpperCase() === upper && num(p.ExchangeRate))?.ExchangeRate)
        || shipRates[upper]
        || globalRateFor(upper));
  };
  const money = (section: string, value: string, currencyField: string): [string, string] => {
    const by = new Map<string, number>();
    rows(section).forEach((r) => num(r[value]) && by.set(r[currencyField] || '?', (by.get(r[currencyField] || '?') ?? 0) + num(r[value])));
    if (!by.size) return ['—', 'Not entered'];
    const parts = Array.from(by);
    const known = parts.every(([c]) => rateFor(c));
    const totalINR = parts.reduce((n, [c, v]) => n + v * rateFor(c), 0);
    return [parts.map(([c, v]) => `${c} ${whole(v)}`).join(' + '), known ? formatFull(totalINR) : '₹ rate not entered'];
  };
  const [poValue, poInr] = money('PurchaseOrder', 'TotalPOValue', 'POCurrency');
  const [ciValue, ciInr] = money('CommercialInvoice', 'CommercialInvoiceValue', 'CommercialInvoiceCurrency');

  const today = new Date().setHours(0, 0, 0, 0);
  const daysTo = (d: string) => Math.round((time(d) - today) / 864e5);

  // Due date per invoice, from its PO's Payment Terms - same rule the dashboard/alerts use.
  const dueDateFor = (ci: Row) => {
    const po = rows('PurchaseOrder').find((p) => p.PONumber === ci.PO_No) ?? rows('PurchaseOrder')[0];
    const term = (po?.PaymentTerms ?? '').trim();
    const master = paymentTerms.find((e) => e.name.trim().toLowerCase() === term.toLowerCase());
    const rule = ruleFromMaster(master, term);
    const byPO = (name: string) => rows(name).find((r) => r.PO_No === ci.PO_No) ?? rows(name)[0];
    const bl = byPO('Transport');
    return computeDueDate(rule, {
      delivery: po?.DeliveryDateETD || po?.ExpectedDateETA,
      pi: byPO('ProformaInvoice')?.ProformaInvoiceDate,
      invoice: ci.CommercialInvoiceDate,
      bl: bl?.BLDate || bl?.BL_MAWBDate,
      boe: byPO('BillOfEntry')?.BOEDate,
    });
  };
  const due = rows('CommercialInvoice').map(dueDateFor).filter(Boolean).sort()[0] as string | undefined;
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
    { label: 'Duty Paid', value: duty ? formatFull(duty) : '—', note: !duty ? 'Not entered' : dutyPaid ? 'Paid' : 'Pending', Ico: Receipt, color: '#e8720c', tone: dutyPaid ? good : warn },
    { label: 'Total Charges', value: chargeTotal ? formatFull(chargeTotal) : '—', note: chargeTotal ? 'Including duty' : 'Not entered', Ico: IndianRupee, color: '#0d9488' },
    { label: 'Payment Due', value: due ? day(due) : '—', note: dueNote, Ico: CalendarDays, color: '#e5484d', tone: !unpaid ? good : dueIn !== null && dueIn < 0 ? bad : warn },
    { label: 'Delivery Status', value: delivery, note: eta ? `ETA ${eta}` : 'Add the ETA', Ico: Truck, color: '#1a73e8', valueTone: delivery === 'Delayed' ? bad : good },
  ];

  // Search by shipment number, vendor or PO number
  const find = (text: string, exact: boolean) => {
    const q = text.trim().toLowerCase();
    setMiss(false);
    if (!q) return;
    const has = (v: unknown) => (exact ? String(v ?? '').toLowerCase() === q : String(v ?? '').toLowerCase().includes(q));
    const match = list.find((x) => [x.ShipmentNo, x.VendorName, x.PONumbers].some(has));
    if (match) setNo(match.ShipmentNo);
    else if (!exact) setMiss(true);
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

  const stateOf = (i: number, x: { date: string }) => (i === latest ? 'now' : x.date ? 'done' : i < latest ? 'skip' : 'todo');
  const ModeIcon = MODE_ICONS[mode] as typeof Ship | undefined; // no icon until a mode is entered

  // ── Charges tab: a card per benefit/agent, plus a breakdown donut, an LC timeline and a summary ──
  const lc = rows('LetterOfCredit')[0] ?? {};
  const epcg = rows('EPCG')[0] ?? {};
  const scrip = rows('ScripDetails')[0] ?? {};
  const cha = rows('CHAAgent')[0] ?? {};
  const freightCharge = total('Freight', 'ImportFreightCharges');
  const lcCharges = total('LetterOfCredit', 'LCOpeningCharges') + total('LetterOfCredit', 'AmendmentCharges');
  const chaCharges = charges.filter(([name]) => !['Import Freight Charges', 'LC Charges'].includes(name));
  const chaTotal = chaCharges.reduce((n, [, v]) => n + v, 0);
  const epcgPct = num(epcg.EPCGValue) ? Math.round((num(epcg.UsageValue) / num(epcg.EPCGValue)) * 100) : null;

  const donutSlices: [string, number, string][] = [
    ['Freight', freightCharge, '#1a73e8'], ['Duty', duty, '#0f9d58'],
    ['CHA', chaTotal - duty, '#f59e0b'], ['Other', lcCharges, '#8b5cf6'],
  ];
  let acc = 0;
  const donutStops = donutSlices.map(([, v, c]) => {
    const from = acc;
    acc += chargeTotal ? (v / chargeTotal) * 100 : 0;
    return `${c} ${from}% ${acc}%`;
  }).join(', ');

  const lcSteps = [
    { name: 'LC Request', date: lc.LCRequestDate ? day(lc.LCRequestDate) : '' },
    { name: 'LC Draft', date: lc.LCDraftDate ? day(lc.LCDraftDate) : '' },
    { name: 'LC Release', date: lc.LCReleaseDate ? day(lc.LCReleaseDate) : '' },
    { name: 'Payment', date: !unpaid ? 'Paid' : due ? day(due) : '' },
  ];
  const lcLatest = lcSteps.reduce((last, s, i) => (s.date ? i : last), -1);

  const chargesTab = (
    <>
      <div className="sd-charge-grid">
        <section className="sd-card sd-benefit">
          <h2><span className="sd-badge" style={{ color: '#0f9d58' }}><ShieldCheck size={18} /></span>L/C Details
            <button type="button" className="sd-link" onClick={() => scrollToSection('Payments')}>View Details →</button>
          </h2>
          <div className="sd-benefit-body">
            <div className="sd-illus sd-illus-lc"><IllustrationLC /></div>
            <dl className="sd-benefit-dl">
              <div><dt>L/C Request Date</dt><dd>{lc.LCRequestDate ? day(lc.LCRequestDate) : '—'}</dd></div>
              <div><dt>L/C Draft Date</dt><dd>{lc.LCDraftDate ? day(lc.LCDraftDate) : '—'}</dd></div>
              <div><dt>L/C Release Date</dt><dd>{lc.LCReleaseDate ? day(lc.LCReleaseDate) : '—'}</dd></div>
              <div><dt>L/C Opening Charges</dt><dd>{amount(num(lc.LCOpeningCharges))}</dd></div>
              <div><dt>Amendment Charges</dt><dd>{amount(num(lc.AmendmentCharges))}</dd></div>
            </dl>
          </div>
        </section>

        <section className="sd-card sd-benefit">
          <h2><span className="sd-badge" style={{ color: '#1a73e8' }}><Ship size={18} /></span>Freight Charges</h2>
          <div className="sd-benefit-body sd-freight-body">
            <div className="sd-illus sd-illus-ship"><IllustrationShip /></div>
            <div className="sd-freight-stat"><small>Import Freight Charges</small><b>{amount(freightCharge)}</b></div>
          </div>
        </section>

        <section className="sd-card sd-benefit">
          <h2><span className="sd-badge" style={{ color: '#d97706' }}><Award size={18} /></span>EPCG Details
            <Link className="sd-link" href="/shipment-register/duty-benefits">View Details →</Link>
          </h2>
          <div className="sd-benefit-body">
            <div className="sd-illus sd-illus-epcg"><IllustrationEPCG /></div>
            <dl className="sd-benefit-dl">
              <div><dt>EPCG No</dt><dd>{epcg.EPCGNo || '—'}</dd></div>
              <div><dt>EPCG Date</dt><dd>{epcg.EPCGDate ? day(epcg.EPCGDate) : '—'}</dd></div>
              <div><dt>EPCG Value</dt><dd>{amount(num(epcg.EPCGValue))}</dd></div>
              <div><dt>Usage Value</dt><dd>{amount(num(epcg.UsageValue))}</dd></div>
              <div><dt>Usage Date</dt><dd>{epcg.UsageDate ? day(epcg.UsageDate) : '—'}</dd></div>
            </dl>
          </div>
        </section>
      </div>

      <div className="sd-charge-row2">
        <section className="sd-card sd-benefit">
          <h2><span className="sd-badge" style={{ color: '#8b5cf6' }}><Ticket size={18} /></span>Scrip Details
            <Link className="sd-link" href="/shipment-register/duty-benefits">View Details →</Link>
          </h2>
          <div className="sd-benefit-body">
            <div className="sd-illus sd-illus-scrip"><IllustrationScrip /></div>
            <dl className="sd-benefit-dl">
              <div><dt>Scrip No</dt><dd>{scrip.ScripNo || '—'}</dd></div>
              <div><dt>Scrip Value</dt><dd>{amount(num(scrip.ScripValue))}</dd></div>
              <div><dt>Scrip Port</dt><dd>{scrip.ScripPort || '—'}</dd></div>
              <div><dt>Usage Date</dt><dd>{scrip.UsageDate ? day(scrip.UsageDate) : '—'}</dd></div>
              <div><dt>Usage Value</dt><dd>{amount(num(scrip.UsageValue))}</dd></div>
            </dl>
          </div>
        </section>

        <section className="sd-card sd-cha">
          <h2><span className="sd-badge" style={{ color: '#1565e0' }}><UserCheck size={18} /></span>CHA Agent
            <Link className="sd-link" href="/shipment-register/cha-performance">View Details →</Link>
          </h2>
          <div className="sd-cha-grid">
            <div className="sd-benefit-body sd-cha-id">
              <div className="sd-illus sd-illus-cha"><IllustrationCHA /></div>
              <dl className="sd-benefit-dl">
                <div><dt>CHA Agent Name</dt><dd>{cha.CHAAgentName || '—'}</dd></div>
                <div><dt>CHA Agent Vendor Code</dt><dd>{cha.CHAAgentVendorCode || '—'}</dd></div>
                <div><dt>Clearing Charges</dt><dd>{amount(num(cha.ClearingCharges))}</dd></div>
                <div><dt>Delivery Order Charges</dt><dd>{amount(num(cha.DeliveryOrderCharges))}</dd></div>
                <div><dt>CFS/AAI Charges</dt><dd>{amount(num(cha.CFS_AAICharges))}</dd></div>
              </dl>
            </div>
            <dl className="sd-benefit-dl">
              <div><dt>Import Duty Charges</dt><dd>{amount(num(cha.ImportDutyCharges))}</dd></div>
              <div><dt>Local Transport Charges</dt><dd>{amount(num(cha.LocalTransportCharges))}</dd></div>
              <div><dt>Storage</dt><dd>{amount(num(cha.Storage))}</dd></div>
              <div><dt>Demurrage</dt><dd>{amount(num(cha.Demurrage))}</dd></div>
              <div><dt>Detention</dt><dd>{amount(num(cha.Detention))}</dd></div>
              <div className="sd-cha-total"><dt>Total Charges</dt><dd>{amount(chaTotal)}</dd></div>
            </dl>
          </div>
        </section>
      </div>

      <div className="sd-charge-row3">
        <section className="sd-card">
          <h2>Charges Breakdown</h2>
          <div className="sd-donut-wrap">
            <div className="sd-donut" style={{ background: chargeTotal ? `conic-gradient(${donutStops})` : 'var(--bg-secondary,#eef1f7)' }}>
              <div><b>{amount(chargeTotal)}</b><small>Total</small></div>
            </div>
            <ul className="sd-legend">
              {donutSlices.map(([name, v, c]) => (
                <li key={name}><i style={{ background: c }} />{name}<b>{chargeTotal ? Math.round((v / chargeTotal) * 100) : 0}%</b></li>
              ))}
            </ul>
          </div>
        </section>

        <section className="sd-card">
          <h2>L/C &amp; Payment Timeline</h2>
          <ol className="sd-lc-steps">
            {lcSteps.map((s, i) => {
              const st = i === lcLatest ? 'now' : s.date ? 'done' : i < lcLatest ? 'skip' : 'todo';
              return (
                <li key={s.name} className={st}>
                  <span>{st === 'done' || st === 'skip' ? <Check size={14} /> : <FileText size={14} />}</span>
                  <b>{s.name}</b><small>{s.date || 'Pending'}</small>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="sd-card">
          <h2>Quick Summary</h2>
          <dl className="sd-quick">
            <div><dt><ShieldCheck size={14} /> L/C Charges</dt><dd>{amount(lcCharges)}</dd></div>
            <div><dt><Ship size={14} /> Freight Charges</dt><dd>{amount(freightCharge)}</dd></div>
            <div><dt><IndianRupee size={14} /> Total Charges</dt><dd>{amount(chargeTotal)}</dd></div>
            <div className="sd-quick-ok"><dt><Check size={14} /> EPCG Utilization</dt><dd>{epcgPct != null ? `${epcgPct}%` : '—'}</dd></div>
          </dl>
        </section>
      </div>

      {chargeTable}
    </>
  );

  return (
    <main className="sd">
      <style>{CSS}</style>

      <div className="sd-top">
        <div>
          <p className="sd-crumb">
            <Link href="/">Dashboard</Link><ChevronRight size={13} /><Link href="/shipment-register/history">Shipments</Link><ChevronRight size={13} />{no}
            <span className="sd-chip">{status === 'Arrived' ? 'Completed' : 'In Progress'}</span>
          </p>
          <h1 className="sd-sub"><b>{head.Category || '—'}</b> | Div : {head.Div || '—'} | Vendor : {all('PurchaseOrder', 'VendorName') || '—'}</h1>
        </div>

        <div className="sd-search">
          <Search size={16} />
          <input list="sd-list" placeholder="Search Shipment ID, Vendor or PO Number" aria-label="Search shipments" aria-invalid={miss}
            onChange={(e) => find(e.target.value, true)} onKeyDown={(e) => e.key === 'Enter' && find(e.currentTarget.value, false)} />
          <datalist id="sd-list">{list.map((x) => <option key={x.ShipmentNo} value={x.ShipmentNo}>{x.VendorName} {x.PONumbers}</option>)}</datalist>
          {miss && <small role="alert">No shipment found</small>}
        </div>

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
          <nav className="sd-nav">
            {TABS.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => scrollToSection(t)}>{t}</button>)}
          </nav>

          <div className="sd-kpis">
            {tiles.map(({ label, value, note, Ico, color, tone, valueTone }) => (
              <div key={label} className="sd-card">
                <span style={{ color }}><Ico size={18} /></span>
                <p><small>{label}</small><b style={{ color: valueTone }}>{value}</b><em style={{ color: tone }}>{note}</em></p>
              </div>
            ))}
          </div>

          <section id="Overview" ref={(el) => { sectionRefs.current.Overview = el; }} className="sd-section">
            <h2 className="sd-section-title">Overview</h2>
            <section className="sd-card sd-life">
              <ol className="sd-steps">
                {steps.map((x, i) => {
                  const st = stateOf(i, x);
                  return (
                    <li key={x.name} className={st}>
                      <span>{st === 'done' ? <Check size={16} /> : <x.Icon size={16} />}</span>
                      <b>{x.name}</b><small>{x.date || 'Pending'}</small>
                    </li>
                  );
                })}
              </ol>
            </section>

            <div className="sd-split">
              <section className="sd-card">
                <h2><span className="sd-badge" style={{ color: '#1a73e8' }}><FileText size={16} /></span>Shipment Information</h2>
                <div className="sd-info">
                  {info.map((col, i) => (
                    <dl key={i}>
                      {col.map(([k, v, docTable]) => {
                        const linkedDoc = k === 'Inco Terms' && incoTermsIsFile ? { link: incoTermsRaw } : docTable ? docFor(docTable) : undefined;
                        return (
                          <div key={k}>
                            <dt>{k}</dt>
                            <dd>
                              {k === 'Shipment Mode' && ModeIcon && v ? <><ModeIcon size={14} /> {v}</> : v || '—'}
                              {linkedDoc && (
                                <button type="button" className="sd-field-link" aria-label={`Open ${k} document`} onClick={() => download(linkedDoc.link)}>
                                  <Paperclip size={12} />
                                </button>
                              )}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  ))}
                </div>
              </section>
              <section className="sd-card">
                <h2><span className="sd-badge" style={{ color: '#c026d3' }}><CalendarDays size={16} /></span>Key Dates</h2>
                {keyDates.map(([k, v, c]) => <p key={k} className="sd-date"><i style={{ background: c }} />{k}<b>{v || '—'}</b></p>)}
              </section>
            </div>
          </section>

          <section id="Documents" ref={(el) => { sectionRefs.current.Documents = el; }} className="sd-section">
            <h2 className="sd-section-title">Documents</h2>
            <section className="sd-card">
              {documents.length ? docRows(documents) : (
                <div className="sd-drop">
                  <FileText size={24} />
                  <p>No documents attached. Upload one</p>
                  <Link href={entry}><Upload size={14} />Upload</Link>
                </div>
              )}
            </section>
          </section>

          <section id="Invoices" ref={(el) => { sectionRefs.current.Invoices = el; }} className="sd-section">
            <h2 className="sd-section-title">Invoices</h2>
            {sections('ProformaInvoice', 'CommercialInvoice')}
          </section>

          <section id="Charges" ref={(el) => { sectionRefs.current.Charges = el; }} className="sd-section">
            <h2 className="sd-section-title">Charges</h2>
            {chargesTab}
          </section>

          <section id="Payments" ref={(el) => { sectionRefs.current.Payments = el; }} className="sd-section">
            <h2 className="sd-section-title">Payments</h2>
            {sections('PaymentBank', 'BankDetails', 'LetterOfCredit')}
          </section>

          <section id="History" ref={(el) => { sectionRefs.current.History = el; }} className="sd-section">
            <h2 className="sd-section-title">History</h2>
            <section className="sd-card">
              {history.length
                ? history.map(([d, name]) => <p key={name} className="sd-date"><i style={{ background: '#1a73e8' }} />{name}<b>{d}</b></p>)
                : <p className="sd-muted">No activity yet.</p>}
            </section>
          </section>
        </>
      )}
    </main>
  );
}

const CSS = `
.sd{width:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;font-size:var(--font-size-tiny);color:var(--text-primary,#14213d)}
.sd h1,.sd h2,.sd p,.sd dl,.sd ol,.sd ul,.sd dd{margin:0;padding:0;list-style:none}
.sd a{text-decoration:none;color:inherit}
.sd button{font:inherit;color:inherit;cursor:pointer}
.sd input{font:inherit;background:var(--bg-card,#fff)!important;color:var(--text-primary,#14213d)!important}
.sd small,.sd-muted,.sd dt{color:var(--text-secondary,#5b6785);font-size:var(--font-size-micro)}
.sd-card{min-width:0;box-sizing:border-box;padding:14px 16px;border-radius:10px;border:1px solid var(--border,#dfe5f1);background:var(--bg-card,#fff);box-shadow:0 1px 3px rgba(20,33,61,.05)}
.sd h2{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:12px;font-size:var(--font-size-compact);font-weight:700}
.sd h2 a,.sd .sd-link{border:0;background:none;color:#1565e0;font-size:var(--font-size-micro);font-weight:700}
.sd-top{display:grid;grid-template-columns:1fr minmax(260px,420px) 1fr;align-items:center;gap:12px}
.sd-crumb{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:var(--font-size-micro);color:var(--text-secondary,#5b6785)}
.sd-chip{padding:1px 10px;border-radius:6px;font-size:var(--font-size-micro);color:#0f7a45;background:#dcf7e8;border:1px solid #b7e8cd}
.sd h1.sd-sub{margin-top:6px;font-size:var(--font-size-tiny);font-weight:400}
.sd-sub b{font-weight:800}
.sd-search{position:relative;display:flex;align-items:center;gap:8px;padding:0 14px;border-radius:999px;border:1px solid var(--border,#d5ddee);background:var(--bg-card,#fff);box-shadow:0 1px 4px rgba(21,101,224,.08)}
.sd-search input{flex:1;min-width:0;height:38px;border:0;outline:0}
.sd-search:focus-within{border-color:#1a73e8;box-shadow:0 0 0 3px rgba(26,115,232,.15)}
.sd-search small{position:absolute;left:16px;top:calc(100% + 2px);color:#d92d20}
.sd-tools{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}
.sd-tools>a,.sd-tools>button,.sd summary{display:flex;align-items:center;gap:6px;padding:7px 14px;border-radius:8px;border:1px solid var(--border,#d5ddee);background:var(--bg-card,#fff);font-weight:700;font-size:var(--font-size-micro);cursor:pointer;list-style:none}
.sd details{position:relative}
.sd summary{background:#1a73e8;border-color:#1a73e8;color:#fff}
.sd details>div{position:absolute;right:0;top:calc(100% + 4px);z-index:5;display:flex;flex-direction:column;width:190px;padding:5px;border-radius:9px;border:1px solid var(--border,#d5ddee);background:var(--bg-card,#fff);box-shadow:0 8px 24px rgba(10,30,80,.18)}
.sd details>div>*{padding:8px 10px;border:0;background:none;text-align:left;border-radius:6px}
.sd details>div>*:hover{background:var(--bg-secondary,#eef4ff)}
.sd-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}
.sd-kpis>div{display:flex;gap:12px;align-items:flex-start}
.sd-kpis>div>span{display:flex;flex:none;padding:9px;border-radius:9px;background:color-mix(in srgb,currentColor 11%,var(--bg-card,#fff))}
.sd-kpis p{display:flex;flex-direction:column;gap:2px;min-width:0}
.sd-kpis b{font-size:var(--font-size-heading);overflow-wrap:anywhere}
.sd-kpis em{font-style:normal;font-size:var(--font-size-micro);font-weight:700}
.sd-nav{position:sticky;top:0;z-index:10;display:flex;flex-wrap:wrap;gap:8px;padding:8px;margin:0 -2px;border-radius:12px;background:var(--bg-card,#fff);border:1px solid var(--border,#dfe5f1);box-shadow:0 2px 8px rgba(20,33,61,.06)}
.sd-nav button{padding:8px 16px;border:1px solid transparent;border-radius:8px;background:none;font-weight:700;font-size:var(--font-size-tiny);color:var(--text-secondary,#5b6785)}
.sd-nav button[aria-pressed=true]{background:#1a73e8;border-color:#1a73e8;color:#fff;box-shadow:0 2px 6px rgba(26,115,232,.35)}
.sd-life{padding:20px 10px 16px}
.sd-steps{display:grid;grid-template-columns:repeat(6,1fr);text-align:center}
.sd-steps li{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:var(--font-size-micro);--c:#c9d1e0}
.sd-steps li:not(:first-child)::before{content:'';position:absolute;top:15px;right:50%;width:100%;height:3px;background:var(--c)}
.sd-steps .done{--c:#16a34a}.sd-steps .skip{--c:#14b8a6}.sd-steps .now{--c:#1a62e8}
.sd-steps span{position:relative;z-index:1;display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:var(--c);color:#fff}
.sd-steps .todo span{background:var(--bg-secondary,#e4e9f2);color:var(--text-secondary,#667085)}
.sd-steps .now span{box-shadow:0 0 0 4px rgba(26,98,232,.2)}
.sd-split{display:grid;grid-template-columns:minmax(0,2.4fr) minmax(0,1fr);gap:12px}
.sd-info{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:0 20px}
.sd dl>div{display:grid;grid-template-columns:1fr auto;gap:8px;padding:4px 0}
.sd dd{display:flex;align-items:center;gap:4px;font-size:var(--font-size-tiny);font-weight:700;overflow-wrap:anywhere}
.sd-field-link{display:inline-flex;flex:none;padding:2px;border:0;border-radius:5px;color:#1565e0;background:rgba(21,101,224,.12)}
.sd-field-link:hover{background:rgba(21,101,224,.22)}
.sd-date{display:flex;align-items:center;gap:10px;padding:9px 0!important;border-bottom:1px solid var(--border,#e9eef8);font-size:var(--font-size-tiny)}
.sd-date:last-child{border-bottom:0}
.sd-date i{width:8px;height:8px;border-radius:50%;flex:none}
.sd-date b{margin-left:auto}
.sd-section{display:flex;flex-direction:column;gap:12px;scroll-margin-top:72px}
.sd-section-title{margin:4px 2px 0;font-size:var(--font-size-nav-section);font-weight:800}
.sd table{width:100%;border-collapse:collapse;font-size:var(--font-size-tiny)}
.sd th,.sd td{padding:8px 10px;text-align:right;border-bottom:1px solid var(--border,#e9eef8)}
.sd th:first-child,.sd td:first-child{text-align:left}
.sd thead{background:var(--bg-secondary,#f3f5fa)}
.sd th{font-weight:600;color:var(--text-secondary,#5b6785)}
.sd tfoot td{font-weight:800;color:#1565e0;border-bottom:0}
.sd h2 input{width:90px;padding:3px 8px;border-radius:6px;border:1px solid var(--border,#d5dbe8)}
.sd ol.sd-timeline li{position:relative;display:flex;flex-direction:column;gap:2px;padding:0 0 14px 22px}
.sd-timeline li::before{content:'';position:absolute;left:0;top:4px;width:9px;height:9px;border-radius:50%;background:#1a73e8}
.sd-timeline li:not(:last-child)::after{content:'';position:absolute;left:4px;top:16px;bottom:0;width:1px;background:var(--border,#d5dbe8)}
.sd-timeline b{font-size:var(--font-size-tiny)}
.sd-drop{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:150px;padding:16px;text-align:center;border:1.5px dashed var(--border,#c9d1e0);border-radius:10px;color:var(--text-secondary,#667085)}
.sd .sd-drop a{display:flex;align-items:center;gap:6px;padding:6px 16px;border-radius:7px;border:1px solid var(--border,#d5ddee);background:var(--bg-card,#fff);color:var(--text-primary,#14213d);font-weight:700}
.sd-doc{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--border,#e9eef8)}
.sd-doc>span{display:flex;padding:6px;border-radius:7px;color:#d92d20;background:rgba(217,45,32,.1)}
.sd .sd-doc p{display:flex;flex-direction:column;flex:1;min-width:0;overflow-wrap:anywhere;font-size:var(--font-size-micro)}
.sd-doc button{border:0;background:none;color:#1565e0}

.sd-charge-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.sd-charge-row2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:12px}
.sd-charge-row3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.sd-badge{display:flex;flex:none;padding:7px;border-radius:9px;background:color-mix(in srgb,currentColor 12%,var(--bg-card,#fff))}
.sd-benefit-body{display:flex;align-items:flex-start;gap:14px}
.sd-illus{flex:none;width:68px;height:68px;border-radius:14px;overflow:hidden;padding:4px;box-sizing:border-box}
.sd-illus-lc{background:#eaf7ef}
.sd-illus-ship{background:#eaf2ff}
.sd-illus-epcg{background:#fef6e6}
.sd-illus-scrip{background:#f4f0ff}
.sd-illus-cha{background:#eaf2ff}
.sd-benefit-dl{flex:1;min-width:0}
.sd-benefit-dl>div{display:grid;grid-template-columns:1fr auto;gap:8px;padding:6px 0;border-bottom:1px solid var(--border,#eef1f7)}
.sd-benefit-dl>div:last-child{border-bottom:0}
.sd-benefit-dl dd{font-weight:700}
.sd-freight-body{justify-content:flex-start}
.sd-freight-stat{display:flex;flex-direction:column;gap:4px;justify-content:center}
.sd-freight-stat small{display:block;color:var(--text-secondary,#5b6785)}
.sd-freight-stat b{font-size:var(--font-size-heading)}
.sd-cha-grid{display:grid;grid-template-columns:1.2fr 1fr;gap:0 20px}
.sd-cha-id{align-items:center}
.sd-cha-total{border-top:2px solid var(--border,#d5dbe8)!important;margin-top:4px;padding-top:8px!important}
.sd-cha-total dt,.sd-cha-total dd{font-weight:800;color:#1565e0}
.sd-donut-wrap{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.sd-donut{flex:none;width:112px;height:112px;border-radius:50%;display:flex;align-items:center;justify-content:center}
.sd-donut>div{width:82px;height:82px;border-radius:50%;background:var(--bg-card,#fff);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.sd-donut b{font-size:var(--font-size-tiny)}
.sd-legend{flex:1;min-width:120px;display:flex;flex-direction:column;gap:7px}
.sd-legend li{display:flex;align-items:center;gap:7px;font-size:var(--font-size-micro)}
.sd-legend i{width:9px;height:9px;border-radius:50%;flex:none}
.sd-legend b{margin-left:auto}
.sd-lc-steps{display:grid;grid-template-columns:repeat(4,1fr);text-align:center}
.sd-lc-steps li{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:var(--font-size-micro);--c:#c9d1e0}
.sd-lc-steps li:not(:first-child)::before{content:'';position:absolute;top:15px;right:50%;width:100%;height:3px;background:var(--c)}
.sd-lc-steps .done{--c:#16a34a}.sd-lc-steps .skip{--c:#14b8a6}.sd-lc-steps .now{--c:#1a62e8}
.sd-lc-steps span{position:relative;z-index:1;display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:var(--c);color:#fff}
.sd-lc-steps .todo span{background:var(--bg-secondary,#e4e9f2);color:var(--text-secondary,#667085)}
.sd-lc-steps .now span{box-shadow:0 0 0 4px rgba(26,98,232,.2)}
.sd-quick>div{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border,#eef1f7)}
.sd-quick>div:last-child{border-bottom:0}
.sd-quick dt{display:flex;align-items:center;gap:6px;color:var(--text-primary,#14213d);font-size:var(--font-size-tiny)}
.sd-quick dd{font-weight:800}
.sd-quick-ok dd{color:#0f9d58}
@media(max-width:1150px){.sd-top{grid-template-columns:1fr}.sd-tools{justify-content:flex-start}.sd-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.sd-split{grid-template-columns:1fr}.sd-charge-grid,.sd-charge-row3{grid-template-columns:1fr 1fr}}
@media(max-width:700px){.sd-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.sd-steps{grid-template-columns:repeat(3,1fr);gap:14px 0}.sd-steps li::before{display:none}.sd-charge-grid,.sd-charge-row2,.sd-charge-row3,.sd-cha-grid{grid-template-columns:1fr}.sd-lc-steps{grid-template-columns:repeat(2,1fr);gap:14px 0}.sd-lc-steps li::before{display:none}.sd-info{grid-template-columns:repeat(2,1fr)}}
@media print{body *{visibility:hidden}.sd,.sd *{visibility:visible}.sd{position:absolute;left:0;top:0}.sd-tools,.sd-search,.sd-nav{display:none}}
`;