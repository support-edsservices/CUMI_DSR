// File: frontend/app/shipment-register/details/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award, CalendarDays, Check, ChevronDown, ChevronRight, Clock, CreditCard,
  Download, FileText, IndianRupee, Landmark, Package, Paperclip, Pencil,
  Plane, Printer, Receipt, ShieldCheck, Ship, ShoppingCart, Ticket,
  TrainFront, Truck, UserCheck,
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
const TABS = ['Overview', 'Invoices', 'Charges', 'Payments'] as const;
type TabId = (typeof TABS)[number];

const MODE_ICONS: Record<string, typeof Ship> = {
  Sea: Ship,
  Air: Plane,
  Road: Truck,
  Train: TrainFront,
  Courier: Package,
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const num = (v: unknown) => Number(v) || 0;
const day = (v: unknown) => {
  if (!v) return '';
  const [y, m, d] = String(v).slice(0, 10).split('-');
  return `${d}-${MONTHS[Number(m) - 1]}-${y}`;
};
const time = (d: string) => Date.parse(d.replace(/-/g, ' '));
const whole = (n: number) => Math.round(n).toLocaleString('en-IN');
const amount = (n: number) =>
  n ? n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—';

const compactINR = (n: number) => {
  if (!n) return '₹0';
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)}Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)}L`;
  if (n >= 1e3) return `₹${(n / 1e3).toFixed(1)}K`;
  return `₹${whole(n)}`;
};

export default function ShipmentDetailsPage() {
  const { fetchWithAuth } = useAuth();
  const { currency, rateFor: globalRateFor, formatFull } = useCurrency();
  const [list, setList] = useState<Row[]>([]);
  const [no, setNo] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<TabId>('Overview');
  const [error, setError] = useState('');
  const [typedRate, setTypedRate] = useState('');
  const [paymentTerms, setPaymentTerms] = useState<MasterEntry[]>([]);

  const get = async (url: string) => {
    const res = await fetchWithAuth(url);
    if (!res.ok) throw new Error();
    return res;
  };

  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('no') ?? '';
    get(API)
      .then((r) => r.json())
      .then((rows: Row[]) => {
        setList(rows);
        setNo(asked || rows[0]?.ShipmentNo || '');
      })
      .catch(() => setError('Could not load shipments. Reload the page to try again.'));

    get(`${BASE_URL}/api/masters/payment-terms`)
      .then((r) => r.json())
      .then((entries: MasterEntry[]) => setPaymentTerms(entries))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!no) return;
    let current = true;
    setData(null);
    setError('');
    setTypedRate('');
    window.history.replaceState(null, '', `?no=${encodeURIComponent(no)}`);
    get(`${API}/${encodeURIComponent(no)}`)
      .then((r) => r.json())
      .then((d: Data) => current && setData(d))
      .catch(() => current && setError(`Could not load shipment ${no}.`));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [no]);

  const rows = (s: string) => data?.[s] ?? [];
  const all = (s: string, k: string) =>
    Array.from(new Set(rows(s).map((r) => r[k]).filter(Boolean))).join(', ');
  const date = (s: string, k: string) =>
    day(rows(s).map((r) => r[k]).filter(Boolean).map(String).sort()[0]);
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

  const unpaid =
    rows('PurchaseOrder').some((p) => !['Paid', 'Sample'].includes(p.PaymentStatus)) &&
    !rows('BankDetails').some((b) => b.RemittanceDate);

  const documents = TABLES.flatMap((t) =>
    rows(t.name).flatMap((r) =>
      t.fields
        .filter((f) => f.type === 'f' && r[f.key])
        .map((f) => ({ table: t.name, section: t.title, label: f.label, link: String(r[f.key]) }))
    )
  );
  const docFor = (tableName: string) => documents.find((d) => d.table === tableName);

  const download = async (link: string) => {
    const path = link.split('/api/register/attachments/')[1];
    if (!path) {
      window.open(link, '_blank', 'noopener');
      return;
    }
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

  const renderSectionCard = (name: string) => {
    const t = TABLES.find((x) => x.name === name)!;
    const sectionRows = rows(name);
    return (
      <section key={name} className="sd-card">
        <div className="sd-card-head">
          <h2>
            <span className="sd-ico-pill sd-blue"><FileText size={16} /></span>
            {t.title}
          </h2>
          <span className="sd-count-pill">{sectionRows.length} record{sectionRows.length === 1 ? '' : 's'}</span>
        </div>
        {!sectionRows.length && <p className="sd-muted sd-empty">Nothing entered yet.</p>}
        {sectionRows.map((r, i) => (
          <dl key={i} className="sd-detail-grid">
            {t.fields
              .filter((f) => f.type !== 'f')
              .map((f) => (
                <div key={f.key} className="sd-detail-item">
                  <dt>{f.label}</dt>
                  <dd>
                    {(f.type === 'd'
                      ? day(r[f.key])
                      : f.type === 'c'
                      ? num(r[f.key])
                        ? 'Yes'
                        : 'No'
                      : r[f.key]) || '—'}
                  </dd>
                </div>
              ))}
          </dl>
        ))}
      </section>
    );
  };

  const incoTermsRaw = all('PurchaseOrder', 'IncoTerms');
  const incoTermsIsFile = incoTermsRaw.includes('/');
  const info: [string, string, string?][][] = [
    [['Shipment No.', no, 'Shipment'], ['Category', head.Category, 'Shipment'], ['Div', head.Div, 'Shipment'], ['Vendor', all('PurchaseOrder', 'VendorName'), 'PurchaseOrder']],
    [['PO Number', all('PurchaseOrder', 'PONumber'), 'PurchaseOrder'], ['PO Date', date('PurchaseOrder', 'POCreatedDate'), 'PurchaseOrder'], ['Country of Origin', all('PurchaseOrder', 'CountryOfOrigin'), 'PurchaseOrder'], ['PO Currency', all('PurchaseOrder', 'POCurrency'), 'PurchaseOrder']],
    [['Payment Terms', all('PurchaseOrder', 'PaymentTerms'), 'PurchaseOrder'], ['Inco Terms', incoTermsIsFile ? 'See document' : incoTermsRaw, incoTermsIsFile ? undefined : 'PurchaseOrder'], ['Shipment Mode', mode, 'Transport'], ['Freight Forwarder', all('Transport', 'FreightForwarderName'), 'Transport']],
    [['Vessel / Flight', all('Transport', 'VesselFlightName'), 'Transport'], ['Port of Origin', all('Transport', 'PortOfDispatch'), 'Transport'], ['Port of Delivery', all('Transport', 'PortOfDelivery'), 'Transport'], ['BL No.', blNo, 'Transport'], ['BL Date', blDate, 'Transport']],
  ];

  const keyDates = [
    ['PO Date', steps[0].date, '#1d63ed'],
    ['PI Date', steps[1].date, '#10b981'],
    ['CI Date', date('CommercialInvoice', 'CommercialInvoiceDate'), '#f59e0b'],
    ['ETA', date('PurchaseOrder', 'ExpectedDateETA'), '#8b5cf6'],
    ['Delivery Due', date('PurchaseOrder', 'DeliveryDateETD'), '#64748b'],
  ];

  const entry = `/shipment-register/entry?no=${encodeURIComponent(no)}`;

  const shipRates: Record<string, number> = {};
  for (const sr of rows('ShipmentCurrencyRate')) {
    const code = String(sr.CurrencyCode ?? '').trim().toUpperCase();
    if (code && num(sr.RateINR) > 0) shipRates[code] = num(sr.RateINR);
  }
  const rateFor = (cur: string) => {
    const upper = cur.trim().toUpperCase();
    return upper === 'INR'
      ? 1
      : num(rows('PurchaseOrder').find((p) => String(p.POCurrency ?? '').trim().toUpperCase() === upper && num(p.ExchangeRate))?.ExchangeRate) ||
        shipRates[upper] ||
        globalRateFor(upper);
  };
  const money = (section: string, value: string, currencyField: string): [string, string] => {
    const by = new Map<string, number>();
    rows(section).forEach((r) =>
      num(r[value]) &&
      by.set(r[currencyField] || '?', (by.get(r[currencyField] || '?') ?? 0) + num(r[value]))
    );
    if (!by.size) return ['—', 'Not entered'];
    const parts = Array.from(by);
    const known = parts.every(([c]) => rateFor(c));
    const totalINR = parts.reduce((n, [c, v]) => n + v * rateFor(c), 0);
    return [
      parts.map(([c, v]) => `${c} ${whole(v)}`).join(' + '),
      known ? formatFull(totalINR) : '₹ rate not entered',
    ];
  };
  const [poValue, poInr] = money('PurchaseOrder', 'TotalPOValue', 'POCurrency');
  const [ciValue, ciInr] = money('CommercialInvoice', 'CommercialInvoiceValue', 'CommercialInvoiceCurrency');

  const today = new Date().setHours(0, 0, 0, 0);
  const daysTo = (d: string) => Math.round((time(d) - today) / 864e5);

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
  const dueNote = !unpaid
    ? 'Paid'
    : dueIn === null
    ? 'No due date'
    : dueIn < 0
    ? `Overdue by ${-dueIn} days`
    : `In ${dueIn} Days`;

  const eta = date('PurchaseOrder', 'ExpectedDateETA');
  const delivery = steps[5].date
    ? 'Delivered'
    : status === 'Arrived'
    ? 'Arrived'
    : !eta
    ? 'No ETA'
    : daysTo(eta) < 0
    ? 'Delayed'
    : 'On Track';

  const duty = charges[0][1];
  const dutyPaid =
    duty > 0 && rows('BillOfEntry').filter((b) => num(b.DutyValue)).every((b) => b.PaidDate);

  const tiles = [
    { label: 'PO Value', value: poValue, note: poInr, Ico: ShoppingCart, theme: 'blue' },
    { label: 'Invoice Value', value: ciValue, note: ciInr, Ico: FileText, theme: 'indigo' },
    {
      label: 'Duty Paid',
      value: duty ? formatFull(duty) : '—',
      note: !duty ? 'Not entered' : dutyPaid ? 'Paid' : 'Pending',
      Ico: Receipt,
      theme: 'purple',
      tone: dutyPaid ? 'good' : 'warn',
    },
    {
      label: 'Total Charges',
      value: chargeTotal ? formatFull(chargeTotal) : '—',
      note: chargeTotal ? 'Including duty' : 'Not entered',
      Ico: IndianRupee,
      theme: 'teal',
    },
    {
      label: 'Payment Due',
      value: due ? day(due) : '—',
      note: dueNote,
      Ico: CalendarDays,
      theme: 'amber',
      tone: !unpaid ? 'good' : dueIn !== null && dueIn < 0 ? 'bad' : 'warn',
    },
    {
      label: 'Delivery Status',
      value: delivery,
      note: eta ? `ETA ${eta}` : 'Add the ETA',
      Ico: Truck,
      theme: 'green',
      tone: delivery === 'Delayed' ? 'bad' : 'good',
    },
  ];

  const exportCharges = () => {
    const csv = [['Charge Type', 'Amount (INR)'], ...charges, ['Total', chargeTotal]]
      .map((r) => r.join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `charges-${no.replace(/[^\w-]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stateOf = (i: number, x: { date: string }) =>
    i === latest ? 'now' : x.date ? 'done' : i < latest ? 'skip' : 'todo';
  const ModeIcon = MODE_ICONS[mode] as typeof Ship | undefined;

  // Charges dashboard calculations
  const lc = rows('LetterOfCredit')[0] ?? {};
  const epcg = rows('EPCG')[0] ?? {};
  const scrip = rows('ScripDetails')[0] ?? {};
  const cha = rows('CHAAgent')[0] ?? {};
  const freightCharge = total('Freight', 'ImportFreightCharges');
  const lcCharges =
    total('LetterOfCredit', 'LCOpeningCharges') + total('LetterOfCredit', 'AmendmentCharges');
  const cfsStorage = total('CHAAgent', 'CFS_AAICharges') + total('CHAAgent', 'Storage');
  const chaClearing = total('CHAAgent', 'ClearingCharges') + total('CHAAgent', 'DeliveryOrderCharges') + total('CHAAgent', 'LocalTransportCharges');
  const otherCharges = total('CHAAgent', 'Demurrage') + total('CHAAgent', 'Detention') + lcCharges;
  const chaTotal = charges
    .filter(([name]) => !['Import Freight Charges', 'LC Charges'].includes(name))
    .reduce((n, [, v]) => n + v, 0);

  const epcgPct = num(epcg.EPCGValue)
    ? Math.min(100, Math.round((num(epcg.UsageValue) / num(epcg.EPCGValue)) * 100))
    : 0;
  const scripPct = num(scrip.ScripValue)
    ? Math.min(100, Math.round((num(scrip.UsageValue) / num(scrip.ScripValue)) * 100))
    : 0;

  const donutSlices: [string, number, string][] = [
    ['Import Duty', duty, '#1d63ed'],
    ['Freight', freightCharge, '#10b981'],
    ['CHA & Clearing', chaClearing, '#f59e0b'],
    ['CFS / Storage', cfsStorage, '#8b5cf6'],
    ['Other Charges', otherCharges, '#22c55e'],
  ];
  let acc = 0;
  const donutStops = donutSlices
    .map(([, v, c]) => {
      const from = acc;
      acc += chargeTotal ? (v / chargeTotal) * 100 : 0;
      return `${c} ${from}% ${acc}%`;
    })
    .join(', ');

  const lcSteps = [
    { name: 'LC Request', date: lc.LCRequestDate ? day(lc.LCRequestDate) : '' },
    { name: 'LC Draft', date: lc.LCDraftDate ? day(lc.LCDraftDate) : '' },
    { name: 'LC Release', date: lc.LCReleaseDate ? day(lc.LCReleaseDate) : '' },
    { name: 'Payment', date: !unpaid ? 'Paid' : due ? day(due) : '' },
  ];
  const lcLatest = lcSteps.reduce((last, s, i) => (s.date ? i : last), -1);

  const hasProforma = rows('ProformaInvoice').length > 0;

  return (
    <main className="sd">
      <style>{CSS}</style>

      {/* Top Bar */}
      <header className="sd-top">
        <div className="sd-top-left">
          <p className="sd-crumb">
            <Link href="/">Dashboard</Link>
            <ChevronRight size={13} />
            <Link href="/shipment-register/history">Shipments</Link>
            <ChevronRight size={13} />
            <span className="sd-crumb-active">{no || '—'}</span>
            <span className={`sd-status-pill ${status === 'Arrived' ? 'is-done' : 'is-progress'}`}>
              {status === 'Arrived' ? 'Completed' : status}
            </span>
          </p>
          <h1 className="sd-sub">
            <b>{head.Category || '—'}</b>
            <span className="sd-sep">|</span> Div: {head.Div || '—'}
            <span className="sd-sep">|</span> Vendor: {all('PurchaseOrder', 'VendorName') || '—'}
          </h1>
        </div>

        {/* Replaced datalist tooltip input with a styled Select dropdown */}
        <div className="sd-select-wrap">
          <Ship size={15} className="sd-select-icon" />
          <select
            className="sd-select"
            aria-label="Select shipment"
            value={no}
            onChange={(e) => setNo(e.target.value)}
          >
            {!list.length && <option value="">Loading shipments…</option>}
            {list.map((x) => {
              const vendor = x.VendorName ? ` — ${x.VendorName}` : '';
              const po = x.PONumbers ? ` (${x.PONumbers})` : '';
              return (
                <option key={x.ShipmentNo} value={x.ShipmentNo}>
                  {x.ShipmentNo}{vendor}{po}
                </option>
              );
            })}
          </select>
          <ChevronDown size={15} className="sd-select-caret" />
        </div>

        <div className="sd-tools">
          <Link href={entry} className="sd-btn">
            <Pencil size={14} /> Edit
          </Link>
          <button type="button" className="sd-btn" onClick={() => window.print()}>
            <Printer size={14} /> Print
          </button>
          <button
            type="button"
            className="sd-btn"
            title="Choose Save as PDF in the print window"
            onClick={() => window.print()}
          >
            <Download size={14} /> PDF
          </button>
          <details>
            <summary className="sd-btn sd-btn-primary">Actions ▾</summary>
            <div>
              <Link href={entry}>Update shipment</Link>
              <Link href={`/shipment-register/lifecycle?no=${encodeURIComponent(no)}`}>View life cycle</Link>
              <button type="button" onClick={exportCharges}>Export charges (CSV)</button>
              <Link href="/alerts">All alerts</Link>
            </div>
          </details>
        </div>
      </header>

      {error && <p className="sd-alert" role="alert">{error}</p>}
      {!data && !error && <p className="sd-muted sd-loading">{no ? 'Loading shipment details…' : 'No shipments to show yet.'}</p>}

      {data && (
        <>
          {/* Tab Bar */}
          <nav className="sd-nav" aria-label="Shipment detail sections">
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </nav>

          {/* OVERVIEW TAB (Up to Key Dates) */}
          {tab === 'Overview' && (
            <div className="sd-panel">
              <div className="sd-kpis">
                {tiles.map(({ label, value, note, Ico, theme, tone }) => (
                  <div key={label} className="sd-card sd-kpi-card">
                    <div className="sd-kpi-top">
                      <span className={`sd-ico-pill sd-${theme}`}><Ico size={16} /></span>
                      <small>{label}</small>
                    </div>
                    <b className={`sd-kpi-val ${tone ? `tone-${tone}` : ''}`}>{value}</b>
                    <em className={`sd-kpi-note ${tone ? `tone-${tone}` : ''}`}>{note}</em>
                  </div>
                ))}
              </div>

              <section className="sd-card sd-life">
                <ol className="sd-steps">
                  {steps.map((x, i) => {
                    const st = stateOf(i, x);
                    return (
                      <li key={x.name} className={st}>
                        <span>{st === 'done' ? <Check size={16} /> : <x.Icon size={16} />}</span>
                        <b>{x.name}</b>
                        <small>{x.date || 'Pending'}</small>
                      </li>
                    );
                  })}
                </ol>
              </section>

              <div className="sd-split">
                <section className="sd-card">
                  <div className="sd-card-head">
                    <h2>
                      <span className="sd-ico-pill sd-blue"><FileText size={16} /></span>
                      Shipment Information
                    </h2>
                  </div>
                  <div className="sd-info">
                    {info.map((col, i) => (
                      <dl key={i}>
                        {col.map(([k, v, docTable]) => {
                          const linkedDoc =
                            k === 'Inco Terms' && incoTermsIsFile
                              ? { link: incoTermsRaw }
                              : docTable
                              ? docFor(docTable)
                              : undefined;
                          return (
                            <div key={k} className="sd-info-row">
                              <dt>{k}</dt>
                              <dd>
                                {k === 'Shipment Mode' && ModeIcon && v ? (
                                  <>
                                    <ModeIcon size={14} /> {v}
                                  </>
                                ) : (
                                  v || '—'
                                )}
                                {linkedDoc && (
                                  <button
                                    type="button"
                                    className="sd-field-link"
                                    aria-label={`Open ${k} document`}
                                    onClick={() => download(linkedDoc.link)}
                                  >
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
                  <div className="sd-card-head">
                    <h2>
                      <span className="sd-ico-pill sd-purple"><CalendarDays size={16} /></span>
                      Key Dates
                    </h2>
                  </div>
                  <div className="sd-dates-list">
                    {keyDates.map(([k, v, c]) => (
                      <div key={k} className="sd-date">
                        <i style={{ background: c }} />
                        <span>{k}</span>
                        <b>{v || '—'}</b>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* INVOICES TAB (Hide Proforma Invoices completely if empty) */}
          {tab === 'Invoices' && (
            <div className="sd-panel">
              {hasProforma && renderSectionCard('ProformaInvoice')}
              {renderSectionCard('CommercialInvoice')}
            </div>
          )}

          {/* CHARGES TAB (Dashboard layout + Breakdown Table) */}
          {tab === 'Charges' && (
            <div className="sd-panel">
              {/* Row 1: KPI & Utilization Summary */}
              <div className="sd-charge-kpis">
                <section className="sd-card sd-mini-kpi">
                  <div className="sd-kpi-top">
                    <span className="sd-ico-pill sd-blue"><IndianRupee size={16} /></span>
                    <small>Total Charges</small>
                  </div>
                  <b>{compactINR(chargeTotal)}</b>
                  <em>{formatFull(chargeTotal)}</em>
                </section>
                <section className="sd-card sd-mini-kpi">
                  <div className="sd-kpi-top">
                    <span className="sd-ico-pill sd-teal"><Ship size={16} /></span>
                    <small>Freight Charges</small>
                  </div>
                  <b>{compactINR(freightCharge)}</b>
                  <em>{amount(freightCharge)}</em>
                </section>
                <section className="sd-card sd-mini-kpi">
                  <div className="sd-kpi-top">
                    <span className="sd-ico-pill sd-purple"><Receipt size={16} /></span>
                    <small>Import Duty</small>
                  </div>
                  <b>{compactINR(duty)}</b>
                  <em className={dutyPaid ? 'tone-good' : 'tone-warn'}>
                    {duty ? (dutyPaid ? 'Paid' : 'Pending') : 'Not entered'}
                  </em>
                </section>
                <section className="sd-card sd-mini-kpi">
                  <div className="sd-kpi-top">
                    <span className="sd-ico-pill sd-amber"><ShieldCheck size={16} /></span>
                    <small>L/C Charges</small>
                  </div>
                  <b>{compactINR(lcCharges)}</b>
                  <em>{amount(lcCharges)}</em>
                </section>
              </div>

              {/* Row 2: Donut Chart + EPCG/Scrip Utilization + LC Timeline */}
              <div className="sd-charge-row3">
                <section className="sd-card">
                  <div className="sd-card-head">
                    <h2>
                      <span className="sd-ico-pill sd-blue"><IndianRupee size={16} /></span>
                      Cost Breakdown
                    </h2>
                  </div>
                  <div className="sd-donut-wrap">
                    <div
                      className="sd-donut"
                      style={{
                        background: chargeTotal
                          ? `conic-gradient(${donutStops})`
                          : '#eef2f9',
                      }}
                    >
                      <div>
                        <b>{compactINR(chargeTotal)}</b>
                        <small>Total Charges</small>
                      </div>
                    </div>
                    <ul className="sd-legend">
                      {donutSlices.map(([name, v, c]) => (
                        <li key={name}>
                          <i style={{ background: c }} />
                          <span>{name}</span>
                          <b>{chargeTotal ? `${((v / chargeTotal) * 100).toFixed(1)}%` : '0.0%'}</b>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                <section className="sd-card">
                  <div className="sd-card-head">
                    <h2>
                      <span className="sd-ico-pill sd-indigo"><Award size={16} /></span>
                      EPCG / Scrip Utilization
                    </h2>
                  </div>
                  <div className="sd-bars">
                    <div className="sd-bar-item">
                      <div className="sd-bar-label">
                        <span>EPCG Usage ({epcg.EPCGNo || 'N/A'})</span>
                        <b>{epcgPct}%</b>
                      </div>
                      <div className="sd-bar-track">
                        <div className="sd-bar-fill" style={{ width: `${epcgPct}%`, background: '#1d63ed' }} />
                      </div>
                      <small>{amount(num(epcg.UsageValue))} / {amount(num(epcg.EPCGValue))}</small>
                    </div>
                    <div className="sd-bar-item">
                      <div className="sd-bar-label">
                        <span>Scrip Usage ({scrip.ScripNo || 'N/A'})</span>
                        <b>{scripPct}%</b>
                      </div>
                      <div className="sd-bar-track">
                        <div className="sd-bar-fill" style={{ width: `${scripPct}%`, background: '#10b981' }} />
                      </div>
                      <small>{amount(num(scrip.UsageValue))} / {amount(num(scrip.ScripValue))}</small>
                    </div>
                  </div>
                </section>

                <section className="sd-card">
                  <div className="sd-card-head">
                    <h2>
                      <span className="sd-ico-pill sd-green"><ShieldCheck size={16} /></span>
                      L/C &amp; Payment Timeline
                    </h2>
                  </div>
                  <ol className="sd-lc-steps">
                    {lcSteps.map((s, i) => {
                      const st = i === lcLatest ? 'now' : s.date ? 'done' : i < lcLatest ? 'skip' : 'todo';
                      return (
                        <li key={s.name} className={st}>
                          <span>{st === 'done' || st === 'skip' ? <Check size={14} /> : <FileText size={14} />}</span>
                          <b>{s.name}</b>
                          <small>{s.date || 'Pending'}</small>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              </div>

              {/* Row 3: Benefit & CHA Agent Cards */}
              <div className="sd-charge-row2">
                <section className="sd-card">
                  <div className="sd-card-head">
                    <h2>
                      <span className="sd-ico-pill sd-blue"><UserCheck size={16} /></span>
                      CHA Agent Details
                    </h2>
                    <Link className="sd-link" href="/shipment-register/cha-performance">View Details →</Link>
                  </div>
                  <div className="sd-cha-grid">
                    <dl className="sd-benefit-dl">
                      <div><dt>CHA Agent Name</dt><dd>{cha.CHAAgentName || '—'}</dd></div>
                      <div><dt>Vendor Code</dt><dd>{cha.CHAAgentVendorCode || '—'}</dd></div>
                      <div><dt>Clearing Charges</dt><dd>{amount(num(cha.ClearingCharges))}</dd></div>
                      <div><dt>Delivery Order Charges</dt><dd>{amount(num(cha.DeliveryOrderCharges))}</dd></div>
                      <div><dt>CFS/AAI Charges</dt><dd>{amount(num(cha.CFS_AAICharges))}</dd></div>
                    </dl>
                    <dl className="sd-benefit-dl">
                      <div><dt>Import Duty Charges</dt><dd>{amount(num(cha.ImportDutyCharges))}</dd></div>
                      <div><dt>Local Transport Charges</dt><dd>{amount(num(cha.LocalTransportCharges))}</dd></div>
                      <div><dt>Storage</dt><dd>{amount(num(cha.Storage))}</dd></div>
                      <div><dt>Demurrage / Detention</dt><dd>{amount(num(cha.Demurrage) + num(cha.Detention))}</dd></div>
                      <div className="sd-cha-total"><dt>Total CHA Charges</dt><dd>{amount(chaTotal)}</dd></div>
                    </dl>
                  </div>
                </section>

                <section className="sd-card">
                  <div className="sd-card-head">
                    <h2>
                      <span className="sd-ico-pill sd-purple"><Ticket size={16} /></span>
                      L/C, EPCG &amp; Scrip Summary
                    </h2>
                    <Link className="sd-link" href="/shipment-register/duty-benefits">View Details →</Link>
                  </div>
                  <dl className="sd-benefit-dl">
                    <div><dt>L/C Request Date</dt><dd>{lc.LCRequestDate ? day(lc.LCRequestDate) : '—'}</dd></div>
                    <div><dt>L/C Release Date</dt><dd>{lc.LCReleaseDate ? day(lc.LCReleaseDate) : '—'}</dd></div>
                    <div><dt>EPCG Date / Value</dt><dd>{epcg.EPCGDate ? day(epcg.EPCGDate) : '—'} · {amount(num(epcg.EPCGValue))}</dd></div>
                    <div><dt>Scrip Port / Value</dt><dd>{scrip.ScripPort || '—'} · {amount(num(scrip.ScripValue))}</dd></div>
                  </dl>
                </section>
              </div>

              {/* Row 4: Import Charges Breakdown Table */}
              <section className="sd-card">
                <div className="sd-card-head">
                  <h2>
                    <span className="sd-ico-pill sd-teal"><Receipt size={16} /></span>
                    Import Charges Breakdown (multi-currency)
                  </h2>
                  {currency === 'INR' ? (
                    <label className="sd-rate-input">
                      ₹ per USD
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={typedRate || poRate || globalRateFor('USD') || ''}
                        onChange={(e) => setTypedRate(e.target.value)}
                      />
                    </label>
                  ) : (
                    <span className="sd-count-pill">1 {currency} = ₹ {rate}</span>
                  )}
                </div>
                <div className="sd-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Charge Type</th>
                        <th>Amount ({targetCurrency})</th>
                        <th>Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {charges.map(([name, v]) => (
                        <tr key={name}>
                          <td>{name}</td>
                          <td>{usd(v)}</td>
                          <td>{amount(v)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td>Total Charges</td>
                        <td>{usd(chargeTotal)}</td>
                        <td>{amount(chargeTotal)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                {!rate && <p className="sd-muted sd-note">Enter ₹ per USD above to see USD conversions.</p>}
              </section>
            </div>
          )}

          {/* PAYMENTS TAB */}
          {tab === 'Payments' && (
            <div className="sd-panel">
              <div className="sd-charge-kpis">
                <section className="sd-card sd-mini-kpi">
                  <div className="sd-kpi-top">
                    <span className="sd-ico-pill sd-blue"><ShoppingCart size={16} /></span>
                    <small>PO Value</small>
                  </div>
                  <b>{poValue}</b>
                  <em>{poInr}</em>
                </section>
                <section className="sd-card sd-mini-kpi">
                  <div className="sd-kpi-top">
                    <span className="sd-ico-pill sd-indigo"><FileText size={16} /></span>
                    <small>Invoice Value</small>
                  </div>
                  <b>{ciValue}</b>
                  <em>{ciInr}</em>
                </section>
                <section className="sd-card sd-mini-kpi">
                  <div className="sd-kpi-top">
                    <span className="sd-ico-pill sd-amber"><CalendarDays size={16} /></span>
                    <small>Payment Due</small>
                  </div>
                  <b>{due ? day(due) : '—'}</b>
                  <em className={!unpaid ? 'tone-good' : dueIn !== null && dueIn < 0 ? 'tone-bad' : 'tone-warn'}>
                    {dueNote}
                  </em>
                </section>
                <section className="sd-card sd-mini-kpi">
                  <div className="sd-kpi-top">
                    <span className="sd-ico-pill sd-green"><CreditCard size={16} /></span>
                    <small>Payment Status</small>
                  </div>
                  <b className={!unpaid ? 'tone-good' : 'tone-warn'}>
                    {!unpaid ? 'Paid' : 'Pending'}
                  </b>
                  <em>{all('PurchaseOrder', 'PaymentTerms') || 'No terms set'}</em>
                </section>
              </div>

              <div className="sd-payments-grid">
                {renderSectionCard('PaymentBank')}
                {renderSectionCard('BankDetails')}
                {renderSectionCard('LetterOfCredit')}
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}

const CSS = `
.sd{
  width:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:16px;
  padding:4px 0 24px;
  font-size:13px;color:#0f172a;
}
.sd h1,.sd h2,.sd p,.sd dl,.sd ol,.sd ul,.sd dd{margin:0;padding:0;list-style:none}
.sd a{text-decoration:none;color:inherit}
.sd button{font:inherit;color:inherit;cursor:pointer}
.sd small,.sd-muted,.sd dt{color:#64748b;font-size:12px}

.sd-card{
  min-width:0;box-sizing:border-box;padding:18px 20px;border-radius:16px;
  border:1px solid #e6edf7;background:#ffffff;
  box-shadow:0 2px 10px rgba(15,23,42,.035);
}
.sd-card-head{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px}
.sd h2{display:flex;align-items:center;gap:10px;font-size:15px;font-weight:700;color:#0f172a}
.sd .sd-link{color:#1d63ed;font-size:12px;font-weight:600}
.sd .sd-link:hover{text-decoration:underline}
.sd-count-pill{
  padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;
  color:#475569;background:#f1f5f9;border:1px solid #e2e8f0;
}

.sd-ico-pill{
  display:inline-flex;align-items:center;justify-content:center;flex:none;
  width:32px;height:32px;border-radius:10px;
}
.sd-blue{background:#eaf2ff;color:#1d63ed}
.sd-indigo{background:#eef2ff;color:#4f46e5}
.sd-purple{background:#f3e8ff;color:#7c3aed}
.sd-teal{background:#e6f7f5;color:#0d9488}
.sd-amber{background:#fff7ed;color:#ea580c}
.sd-green{background:#ecfdf5;color:#059669}

.tone-good{color:#059669!important}
.tone-warn{color:#d97706!important}
.tone-bad{color:#dc2626!important}

/* Header */
.sd-top{display:grid;grid-template-columns:1fr minmax(260px,360px) auto;align-items:center;gap:16px}
.sd-crumb{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:12px;color:#64748b}
.sd-crumb-active{font-weight:600;color:#0f172a}
.sd-status-pill{
  padding:2px 10px;border-radius:999px;font-size:11px;font-weight:600;
}
.sd-status-pill.is-done{color:#047857;background:#d1fae5}
.sd-status-pill.is-progress{color:#1d4ed8;background:#dbeafe}
.sd h1.sd-sub{margin-top:6px;font-size:15px;font-weight:400;color:#334155}
.sd-sub b{font-weight:800;color:#0f172a}
.sd-sep{color:#cbd5e1;margin:0 4px}

/* Styled Select Dropdown */
.sd-select-wrap{
  position:relative;display:flex;align-items:center;
  background:#fff;border:1px solid #d8e2f0;border-radius:12px;
  box-shadow:0 1px 4px rgba(15,23,42,.04);transition:border-color .15s,box-shadow .15s;
}
.sd-select-wrap:focus-within{border-color:#1d63ed;box-shadow:0 0 0 3px rgba(29,99,237,.14)}
.sd-select-icon{position:absolute;left:12px;color:#1d63ed;pointer-events:none}
.sd-select-caret{position:absolute;right:12px;color:#64748b;pointer-events:none}
.sd-select{
  width:100%;height:40px;padding:0 36px 0 36px;border:0;outline:0;background:transparent;
  font:inherit;font-size:13px;font-weight:600;color:#0f172a;cursor:pointer;
  appearance:none;-webkit-appearance:none;
}

.sd-tools{display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:8px}
.sd-btn{
  display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 14px;border-radius:10px;
  border:1px solid #d8e2f0;background:#fff;font-size:12px;font-weight:600;color:#1e293b;
  box-shadow:0 1px 2px rgba(15,23,42,.03);list-style:none;
}
.sd-btn:hover{background:#f8fafc;border-color:#cbd5e1}
.sd-btn-primary{background:#1d63ed;border-color:#1d63ed;color:#fff}
.sd-btn-primary:hover{background:#1752c7}
.sd details{position:relative}
.sd details>div{
  position:absolute;right:0;top:calc(100% + 6px);z-index:20;display:flex;flex-direction:column;
  width:190px;padding:6px;border-radius:12px;border:1px solid #e2e8f0;background:#fff;
  box-shadow:0 10px 28px rgba(15,23,42,.12);
}
.sd details>div>*{padding:9px 12px;border:0;background:none;text-align:left;border-radius:8px;font-size:12px;font-weight:500}
.sd details>div>*:hover{background:#f1f5ff;color:#1d63ed}

/* Tabs */
.sd-nav{
  display:inline-flex;align-self:flex-start;flex-wrap:wrap;gap:6px;padding:6px;
  border-radius:14px;background:#ffffff;border:1px solid #e6edf7;
  box-shadow:0 2px 8px rgba(15,23,42,.04);
}
.sd-nav button{
  padding:9px 20px;border:0;border-radius:10px;background:transparent;
  font-size:13px;font-weight:600;color:#64748b;transition:all .15s;
}
.sd-nav button:hover{color:#0f172a;background:#f8fafc}
.sd-nav button[aria-pressed=true]{
  background:#1d63ed;color:#fff;box-shadow:0 2px 8px rgba(29,99,237,.32);
}

.sd-panel{display:flex;flex-direction:column;gap:16px}
.sd-alert{padding:12px 16px;border-radius:12px;background:#fef2f2;color:#b91c1c;border:1px solid #fecaca}
.sd-loading,.sd-empty{padding:20px 0;text-align:center}
.sd-note{margin-top:10px}

/* KPI Row */
.sd-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px}
.sd-kpi-card{display:flex;flex-direction:column;gap:6px;padding:16px}
.sd-kpi-top{display:flex;align-items:center;gap:8px}
.sd-kpi-top small{font-weight:600;color:#475569;font-size:12px}
.sd-kpi-val{font-size:20px;font-weight:800;color:#0f172a;letter-spacing:-.02em;overflow-wrap:anywhere}
.sd-kpi-note{font-style:normal;font-size:11px;font-weight:600;color:#64748b}

.sd-charge-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.sd-mini-kpi{display:flex;flex-direction:column;gap:6px}
.sd-mini-kpi b{font-size:22px;font-weight:800;color:#0f172a;letter-spacing:-.02em}
.sd-mini-kpi em{font-style:normal;font-size:12px;font-weight:600;color:#64748b}

/* Lifecycle Stepper */
.sd-life{padding:22px 16px 18px}
.sd-steps{display:grid;grid-template-columns:repeat(6,1fr);text-align:center}
.sd-steps li{position:relative;display:flex;flex-direction:column;align-items:center;gap:5px;font-size:12px;--c:#cbd5e1}
.sd-steps li:not(:first-child)::before{content:'';position:absolute;top:17px;right:50%;width:100%;height:3px;background:var(--c)}
.sd-steps .done{--c:#10b981}.sd-steps .skip{--c:#14b8a6}.sd-steps .now{--c:#1d63ed}
.sd-steps span{
  position:relative;z-index:1;display:flex;align-items:center;justify-content:center;
  width:36px;height:36px;border-radius:50%;background:var(--c);color:#fff;
}
.sd-steps .todo span{background:#eef2f7;color:#64748b}
.sd-steps .now span{box-shadow:0 0 0 5px rgba(29,99,237,.18)}

/* Overview Split */
.sd-split{display:grid;grid-template-columns:minmax(0,2.3fr) minmax(0,1fr);gap:16px}
.sd-info{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px 24px}
.sd-info-row{display:flex;flex-direction:column;gap:2px;padding:8px 0;border-bottom:1px solid #f1f5f9}
.sd-info-row dt{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:#64748b}
.sd-info-row dd{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;color:#0f172a;overflow-wrap:anywhere}
.sd-field-link{display:inline-flex;flex:none;padding:3px;border:0;border-radius:6px;color:#1d63ed;background:#eaf2ff}
.sd-field-link:hover{background:#dbeafe}

.sd-dates-list{display:flex;flex-direction:column}
.sd-date{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #f1f5f9;font-size:13px}
.sd-date:last-child{border-bottom:0}
.sd-date i{width:9px;height:9px;border-radius:50%;flex:none}
.sd-date b{margin-left:auto;font-weight:700;color:#0f172a}

/* Detail Grids (Invoices / Payments) */
.sd-detail-grid{
  display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px 20px;
  padding:12px 0;border-bottom:1px solid #f1f5f9;
}
.sd-detail-grid:last-child{border-bottom:0}
.sd-detail-item{display:flex;flex-direction:column;gap:2px}
.sd-detail-item dt{font-size:11px;font-weight:600;color:#64748b}
.sd-detail-item dd{font-size:13px;font-weight:700;color:#0f172a;overflow-wrap:anywhere}

/* Charges Dashboard */
.sd-charge-row3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.sd-charge-row2{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px}
.sd-payments-grid{display:flex;flex-direction:column;gap:16px}

.sd-donut-wrap{display:flex;align-items:center;gap:20px;flex-wrap:wrap}
.sd-donut{
  flex:none;width:136px;height:136px;border-radius:50%;
  display:flex;align-items:center;justify-content:center;
}
.sd-donut>div{
  width:92px;height:92px;border-radius:50%;background:#fff;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
  box-shadow:0 2px 6px rgba(15,23,42,.06);
}
.sd-donut b{font-size:15px;font-weight:800;color:#0f172a}
.sd-donut small{font-size:10px;color:#64748b}
.sd-legend{flex:1;min-width:130px;display:flex;flex-direction:column;gap:9px}
.sd-legend li{display:flex;align-items:center;gap:8px;font-size:12px;color:#334155}
.sd-legend i{width:9px;height:9px;border-radius:50%;flex:none}
.sd-legend b{margin-left:auto;font-weight:700;color:#0f172a}

.sd-bars{display:flex;flex-direction:column;gap:18px;padding-top:6px}
.sd-bar-item{display:flex;flex-direction:column;gap:6px}
.sd-bar-label{display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:600}
.sd-bar-track{height:10px;border-radius:999px;background:#eef2f7;overflow:hidden}
.sd-bar-fill{height:100%;border-radius:999px;transition:width .3s ease}

.sd-lc-steps{display:grid;grid-template-columns:repeat(4,1fr);text-align:center;padding-top:16px}
.sd-lc-steps li{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;--c:#cbd5e1}
.sd-lc-steps li:not(:first-child)::before{content:'';position:absolute;top:16px;right:50%;width:100%;height:3px;background:var(--c)}
.sd-lc-steps .done{--c:#10b981}.sd-lc-steps .skip{--c:#14b8a6}.sd-lc-steps .now{--c:#1d63ed}
.sd-lc-steps span{
  position:relative;z-index:1;display:flex;align-items:center;justify-content:center;
  width:32px;height:32px;border-radius:50%;background:var(--c);color:#fff;
}
.sd-lc-steps .todo span{background:#eef2f7;color:#64748b}
.sd-lc-steps .now span{box-shadow:0 0 0 4px rgba(29,99,237,.18)}

.sd-cha-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 24px}
.sd-benefit-dl>div{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid #f1f5f9}
.sd-benefit-dl>div:last-child{border-bottom:0}
.sd-benefit-dl dd{font-weight:700;color:#0f172a}
.sd-cha-total{border-top:2px solid #e2e8f0!important;margin-top:4px;padding-top:10px!important}
.sd-cha-total dt,.sd-cha-total dd{font-weight:800;color:#1d63ed}

/* Charges Table */
.sd-rate-input{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:#475569}
.sd-rate-input input{
  width:92px;height:32px;padding:0 10px;border-radius:8px;border:1px solid #d8e2f0;
  font:inherit;font-weight:600;color:#0f172a;background:#fff;
}
.sd-table-wrap{overflow-x:auto}
.sd table{width:100%;border-collapse:collapse;font-size:13px}
.sd th,.sd td{padding:11px 14px;text-align:right;border-bottom:1px solid #f1f5f9}
.sd th:first-child,.sd td:first-child{text-align:left}
.sd thead{background:#f8fafc}
.sd th{font-size:12px;font-weight:700;color:#475569}
.sd tbody tr:hover{background:#f8fbff}
.sd tfoot td{font-weight:800;color:#1d63ed;border-bottom:0;background:#f0f6ff}

@media(max-width:1200px){
  .sd-top{grid-template-columns:1fr}
  .sd-tools{justify-content:flex-start}
  .sd-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}
  .sd-charge-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
  .sd-split,.sd-charge-row3,.sd-charge-row2{grid-template-columns:1fr}
}
@media(max-width:700px){
  .sd-kpis,.sd-charge-kpis,.sd-cha-grid{grid-template-columns:1fr}
  .sd-steps{grid-template-columns:repeat(3,1fr);gap:14px 0}
  .sd-steps li::before{display:none}
  .sd-lc-steps{grid-template-columns:repeat(2,1fr);gap:14px 0}
  .sd-lc-steps li::before{display:none}
}
@media print{
  body *{visibility:hidden}
  .sd,.sd *{visibility:visible}
  .sd{position:absolute;left:0;top:0;width:100%}
  .sd-tools,.sd-select-wrap,.sd-nav{display:none!important}
}
`;