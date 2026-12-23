// File: frontend/app/analysis/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  BarChart3, Calendar, CheckCircle2, ChevronDown, Layers, IndianRupee, LayoutGrid, Package, PieChart as PieIcon,
  Plane, Ship, ShieldCheck, Truck, Wallet, Gauge, CalendarClock,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCurrency } from '@/context/CurrencyContext';
import { BASE_URL } from '@/data/ENUM';
import { getDefaultPoDateRange, useShipments, type Shipment } from '../dashboardData';

type Row = Record<string, any>;
type Data = Record<string, Row[]>;
type Range = { from: string; to: string };

const STATUSES = ['Pending Shipment', 'In Transit', 'At Port', 'Customs Clearance', 'Arrived'];
const STATUS_ICON = [Package, Plane, Ship, ShieldCheck, CheckCircle2];
const STATUS_COLOR = ['#8b5cf6', '#1a73e8', '#06b6d4', '#f5a623', '#10b981'];
const COST_COLORS = ['#1a73e8', '#22c7b8', '#f9a825', '#8b5cf6', '#7ac943'];
const TERM_COLORS = ['#1a73e8', '#22c7b8', '#8b5cf6', '#a7b4c8'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const num = (v: unknown) => Number(v) || 0;
const sum = (rows: Row[], ...keys: string[]) => rows.reduce((n, r) => n + keys.reduce((m, k) => m + num(r[k]), 0), 0);
const compact = (n: number) => (n >= 1e7 ? `${(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `${(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : `${Math.round(n)}`);
const short = (n: number) => `₹${compact(n)}`;
const full = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const share = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const day = (v: string) => { const [y, m, d] = v.slice(0, 10).split('-'); return `${d}-${MONTHS[Number(m) - 1]}-${y}`; };

const iso = (d: Date) => d.toLocaleDateString('en-CA');
const asDate = (v: string) => new Date(`${v}T00:00:00`);

// Moves a date by whole months, keeping it inside the target month (31 Jan + 1 month = 28/29 Feb)
function shiftMonths(v: string, by: number) {
  const d = asDate(v);
  const dayOfMonth = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + by);
  d.setDate(Math.min(dayOfMonth, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
}

// The period of the same length (in whole months) that ends the day before `r` starts
function previous(r: Range): Range {
  const [a, b] = [asDate(r.from), asDate(r.to)];
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
  const to = asDate(r.from);
  to.setDate(to.getDate() - 1);
  return { from: shiftMonths(r.from, -months), to: iso(to) };
}

const termGroup = (term: unknown) => {
  const t = String(term ?? '');
  if (/advance/i.test(t)) return 'Advance';
  if (/\bL\/?C\b|letter of credit/i.test(t)) return 'LC';
  const days = /(\d+)\s*days/i.exec(t)?.[1];
  return days ? `${days} Days` : 'Others';
};

// Licence value counts once per licence number; usage adds up
function utilisation(rows: Row[], id: string, value: string) {
  const worth = new Map<string, number>();
  rows.filter((r) => r[id]).forEach((r) => worth.set(r[id], Math.max(worth.get(r[id]) ?? 0, num(r[value]))));
  const total = Array.from(worth.values()).reduce((a, b) => a + b, 0);
  return { total, used: sum(rows.filter((r) => r[id]), 'UsageValue') };
}

function analyse(data: Data, range: Range, category: string, status: string, rateFor: (code?: string) => number) {
  const of = (section: string, no: string) => (data[section] ?? []).filter((r) => r.ShipmentNo === no);
  const ratesByShip = new Map<string, Record<string, number>>();
  for (const sr of data.ShipmentCurrencyRate ?? []) {
    const no = String(sr.ShipmentNo ?? '');
    const code = String(sr.CurrencyCode ?? '').trim().toUpperCase();
    const val = num(sr.RateINR);
    if (no && code && val > 0) {
      const map = ratesByShip.get(no) ?? {};
      map[code] = val;
      ratesByShip.set(no, map);
    }
  }
  const ships = (data.Shipment ?? []).map((h) => {
    const no = String(h.ShipmentNo);
    const cha = of('CHAAgent', no);
    const bank = of('BillOfEntry', no);
    return {
      no, category: String(h.Category ?? ''), status: String(h.Status || 'Pending Shipment'),
      rates: ratesByShip.get(no) ?? {},
      date: of('PurchaseOrder', no).map((p) => String(p.POCreatedDate ?? '').slice(0, 10)).filter(Boolean).sort()[0] ?? '',
      duty: sum(bank, 'DutyValue') || sum(cha, 'ImportDutyCharges'),
      dutyPaid: sum(bank.filter((b) => b.PaidDate), 'DutyValue'),
      freight: sum(of('Freight', no), 'ImportFreightCharges'),
      clearing: sum(cha, 'ClearingCharges', 'DeliveryOrderCharges', 'LocalTransportCharges'),
      storage: sum(cha, 'CFS_AAICharges', 'Storage'),
      other: sum(of('LetterOfCredit', no), 'LCOpeningCharges', 'AmendmentCharges') + sum(cha, 'Demurrage', 'Detention'),
    };
  });
  const shipOf = new Map(ships.map((s) => [s.no, s]));
  const pos = (data.PurchaseOrder ?? []).filter((p) => shipOf.has(p.ShipmentNo)).map((p) => {
    const ship = shipOf.get(p.ShipmentNo)!;
    const cur = String(p.POCurrency || '').trim().toUpperCase();
    const rate = cur === 'INR' ? 1 : (num(p.ExchangeRate) || ship.rates[cur] || rateFor(cur));
    return {
      ship,
      date: String(p.POCreatedDate ?? '').slice(0, 10),
      value: num(p.TotalPOValue) * rate,
      term: termGroup(p.PaymentTerms),
    };
  });

  const okCat = (s: { category: string }) => !category || s.category === category;
  const okStatus = (s: { status: string }) => !status || s.status === status;
  const span = (r: Range) => {
    const inside = (d: string) => !!d && d >= r.from && d <= r.to;
    const mine = ships.filter((s) => inside(s.date) && okCat(s) && okStatus(s));
    const total = (k: 'duty' | 'dutyPaid' | 'freight' | 'clearing' | 'storage' | 'other') => mine.reduce((n, s) => n + s[k], 0);
    const list = pos.filter((p) => inside(p.date) && okCat(p.ship) && okStatus(p.ship));
    return { mine, list, total, value: list.reduce((n, p) => n + p.value, 0),
      charges: ['duty', 'freight', 'clearing', 'storage', 'other'].reduce((n, k) => n + total(k as 'duty'), 0) };
  };
  const now = span(range);
  const before = span(previous(range));

  // one bar group per month in the range (at most the last 24)
  const keys: string[] = [];
  let [y, m] = range.from.slice(0, 7).split('-').map(Number);
  while (`${y}-${String(m).padStart(2, '0')}` <= range.to.slice(0, 7) && keys.length < 120) {
    keys.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  const crossesYears = range.from.slice(0, 4) !== range.to.slice(0, 4);
  const trend = keys.slice(-24).map((key) => {
    const rows = now.list.filter((p) => p.date.slice(0, 7) === key);
    return {
      name: `${MONTHS[Number(key.slice(5)) - 1]}${crossesYears ? ` ${key.slice(2, 4)}` : ''}`,
      Alumina: rows.filter((p) => p.ship.category === 'Alumina').reduce((n, p) => n + p.value, 0),
      'Non Alumina': rows.filter((p) => p.ship.category !== 'Alumina').reduce((n, p) => n + p.value, 0),
    };
  });

  const cost = [
    { name: 'Import Duty', value: now.total('duty') }, { name: 'Freight', value: now.total('freight') },
    { name: 'CHA & Clearing', value: now.total('clearing') }, { name: 'CFS/Storage', value: now.total('storage') },
    { name: 'Other Charges', value: now.total('other') },
  ];

  // shipment status ignores the status filter, so every stage stays visible
  const forStatus = ships.filter((s) => s.date >= range.from && s.date <= range.to && okCat(s));
  const open = ships.filter((s) => okCat(s) && okStatus(s) && s.status !== 'Arrived').length;

  const count = new Map<string, number>();
  now.list.forEach((p) => count.set(p.term, (count.get(p.term) ?? 0) + 1));
  const top = Array.from(count).filter(([n]) => n !== 'Others').sort((x, y) => y[1] - x[1]).slice(0, 3);
  const rest = now.list.length - top.reduce((n, [, v]) => n + v, 0);
  const terms = [...top.map(([name, value]) => ({ name, value })), ...(rest ? [{ name: 'Others', value: rest }] : [])];

  const allowed = new Set(ships.filter((s) => okCat(s) && okStatus(s)).map((s) => s.no));
  return { now, before, trend, cost, forStatus, open, terms, allowed };
}

function Kpi({ label, value, Icon, color, now, prev, costUp, note }: {
  label: string; value: string; Icon: typeof Layers; color: string; now?: number; prev?: number; costUp?: boolean; note?: string;
}) {
  const change = now !== undefined && prev ? Math.round(((now - prev) / prev) * 100) : null;
  const up = (change ?? 0) > 0;
  const good = costUp ? !up : up;
  return (
    <div className="ci-card ci-kpi" title={now !== undefined ? full(now) : undefined}>
      <p><span style={{ background: color }}><Icon size={15} color="#fff" /></span>{label}</p>
      <b>{value}</b>
      {note ? <small>{note}</small>
        : change === null ? <small>— No earlier data</small>
        : change === 0 ? <small>— No change</small>
        : <small className={good ? 'good' : 'bad'}>{up ? '▲ +' : '▼ -'}{Math.abs(change)}% vs prev period</small>}
    </div>
  );
}

function Select({ Icon, value, onChange, children, label }: { Icon: typeof Calendar; value: string | number; onChange: (v: string) => void; children: React.ReactNode; label: string }) {
  return (
    <label className="ci-select">
      <Icon size={16} color="#1a73e8" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
      <ChevronDown size={15} />
    </label>
  );
}

export default function CostInsightsPage() {
  const { fetchWithAuth } = useAuth();
  const { symbol, rateFor, convertFromINR, formatCompact, formatFull } = useCurrency();
  const { poPayments } = useShipments();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const fy = getDefaultPoDateRange('year'); // current financial year, 1 April to 31 March
  const fyRange: Range = { from: fy.startDate.slice(0, 10), to: fy.endDate.slice(0, 10) };
  const [range, setRange] = useState<Range>(fyRange); // start and end date, both chosen by the user
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    fetchWithAuth(`${BASE_URL}/api/analysis`)
      .then((res: Response) => (res.ok ? res.json() : Promise.reject()))
      .then(setData)
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) return <p role="alert">Could not load the analysis. Reload the page to try again.</p>;
  if (!data) return <p>Loading analysis…</p>;

  // Quick choices that fill in the start and end dates
  const today = new Date();
  const fyStart = Number(fyRange.from.slice(0, 4));
  const dayBefore = (v: string) => { const d = asDate(v); d.setDate(d.getDate() - 1); return iso(d); };
  const presets: Record<string, [string, Range]> = {
    fy: [`This Financial Year (${fyStart}-${String((fyStart + 1) % 100).padStart(2, '0')})`, fyRange],
    lastfy: [`Last Financial Year (${fyStart - 1}-${String(fyStart % 100).padStart(2, '0')})`, { from: shiftMonths(fyRange.from, -12), to: dayBefore(fyRange.from) }],
    ...Object.fromEntries([12, 6, 3].map((n): [string, [string, Range]] => [`l${n}`, [`Last ${n} Months`, {
      from: iso(new Date(today.getFullYear(), today.getMonth() - (n - 1), 1)),
      to: iso(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
    }]])),
  };
  const chosen = Object.keys(presets).find((k) => presets[k][1].from === range.from && presets[k][1].to === range.to) ?? 'custom';

  const { now, before, trend, cost, forStatus, open, terms, allowed } = analyse(data, range, category, status, rateFor);
  const displayTrend = trend.map((t) => ({
    ...t,
    Alumina: convertFromINR(t.Alumina),
    'Non Alumina': convertFromINR(t['Non Alumina']),
  }));
  const charges = now.charges;
  const unpaid = poPayments.filter((p: Shipment) => allowed.has(p.id) && !['PAID', 'NO PAYMENT'].includes(p.paymentStatus));
  const pending = unpaid.reduce((n, p) => n + p.valueINR, 0);
  const upcoming = unpaid.filter((p) => p.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4);
  const todayIso = new Date().toLocaleDateString('en-CA');
  const soon = new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA');
  const epcg = utilisation(data.EPCG ?? [], 'EPCGNo', 'EPCGValue');
  const scrip = utilisation(data.ScripDetails ?? [], 'ScripNo', 'ScripValue');
  const maxStatus = Math.max(1, ...STATUSES.map((s) => forStatus.filter((x) => x.status === s).length));

  return (
    <main className="ci">
      <style>{CSS}</style>
      <header>
        <span className="ci-logo"><BarChart3 size={26} color="#1a73e8" /></span>
        <h1>Cost Analysis &amp; Import Insights</h1>
        <label className="ci-date">Start date
          <input type="date" aria-label="Start date" value={range.from} max={range.to}
            onChange={(e) => e.target.value && setRange({ from: e.target.value, to: e.target.value > range.to ? e.target.value : range.to })} />
        </label>
        <label className="ci-date">End date
          <input type="date" aria-label="End date" value={range.to} min={range.from}
            onChange={(e) => e.target.value && setRange({ from: e.target.value < range.from ? e.target.value : range.from, to: e.target.value })} />
        </label>
        <Select Icon={Calendar} label="Quick select" value={chosen} onChange={(k) => presets[k] && setRange(presets[k][1])}>
          {Object.entries(presets).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
          {chosen === 'custom' && <option value="custom">Custom Range</option>}
        </Select>
        <Select Icon={LayoutGrid} label="Category" value={category} onChange={setCategory}>
          <option value="">All Categories</option><option>Alumina</option><option>Non Alumina</option>
        </Select>
        <Select Icon={Truck} label="Shipment status" value={status} onChange={setStatus}>
          <option value="">All Shipment Status</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}
        </Select>
      </header>

      <div className="ci-kpis">
        <Kpi label="Total Import Value" value={formatCompact(now.value)} Icon={IndianRupee} color="#1a73e8" now={now.value} prev={before.value} />
        <Kpi label="Duty Paid" value={formatCompact(now.total('dutyPaid'))} Icon={ShieldCheck} color="#7c4dcc" now={now.total('dutyPaid')} prev={before.total('dutyPaid')} />
        <Kpi label="Total Charges" value={formatCompact(charges)} Icon={Layers} color="#22c7b8" now={charges} prev={before.charges} costUp />
        <Kpi label="Freight Charges" value={formatCompact(now.total('freight'))} Icon={Truck} color="#f5a623" now={now.total('freight')} prev={before.total('freight')} costUp />
        <Kpi label="Pending Payments" value={formatCompact(pending)} Icon={Wallet} color="#1a62e8" note={`${unpaid.length} PO(s) unpaid`} />
        <Kpi label="Active Shipments" value={String(open)} Icon={CheckCircle2} color="#0f9d58" note="Not yet arrived" />
      </div>

      <div className="ci-row a">
        <section className="ci-card">
          <h2><BarChart3 size={17} color="#1a73e8" />Monthly Import Trend
            <span className="ci-legend"><i style={{ background: '#1a62e8' }} />Alumina<i style={{ background: '#22c7b8' }} />Non Alumina</span>
          </h2>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={displayTrend} barGap={3} margin={{ left: 0, right: 8, top: 4 }}>
              <CartesianGrid vertical={false} stroke="var(--border,#e3e8f2)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
              <YAxis tickFormatter={compact} axisLine={false} tickLine={false} width={52} tick={{ fontSize: 12 }}
                label={{ value: `Value (${symbol.trim()})`, angle: -90, position: 'insideLeft', fontSize: 11 }} />
              <Tooltip formatter={(v: any) => `${symbol}${Math.round(Number(v)).toLocaleString('en-IN')}`} cursor={{ fill: 'rgba(26,115,232,.06)' }} />
              <Bar dataKey="Alumina" fill="#1a62e8" radius={[3, 3, 0, 0]} maxBarSize={20} />
              <Bar dataKey="Non Alumina" fill="#22c7b8" radius={[3, 3, 0, 0]} maxBarSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </section>

        <section className="ci-card">
          <h2><PieIcon size={17} color="#1a73e8" />Cost Breakdown</h2>
          <div className="ci-donut">
            <div>
              <ResponsiveContainer width="100%" height={210}>
                <PieChart>
                  <Pie data={charges ? cost : [{ name: 'None', value: 1 }]} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} startAngle={90} endAngle={-270} stroke="var(--bg-card, #fff)" strokeWidth={2}>
                    {(charges ? cost : [{}]).map((_, i) => <Cell key={i} fill={charges ? COST_COLORS[i] : 'var(--border,#e3e8f2)'} />)}
                  </Pie>
                  {charges > 0 && <Tooltip formatter={(v: any) => formatFull(Number(v))} />}
                </PieChart>
              </ResponsiveContainer>
              <p><b>{formatCompact(charges)}</b><small>Total Charges</small></p>
            </div>
            <ul>
              {cost.map((c, i) => <li key={c.name}><i style={{ background: COST_COLORS[i] }} />{c.name}<b>{share(c.value, charges).toFixed(1)}%</b></li>)}
            </ul>
          </div>
        </section>
      </div>

      <div className="ci-row b">
        <section className="ci-card">
          <h2><Truck size={17} color="#1a73e8" />Shipment Status</h2>
          {STATUSES.map((s, i) => {
            const n = forStatus.filter((x) => x.status === s).length;
            const Icon = STATUS_ICON[i];
            return (
              <div key={s} className="ci-status">
                <Icon size={20} color={STATUS_COLOR[i]} />
                <div><small>{s}</small><i><u style={{ width: `${(n / maxStatus) * 100}%`, background: STATUS_COLOR[i] }} /></i></div>
                <b>{n}</b><em>{share(n, forStatus.length)}%</em>
              </div>
            );
          })}
        </section>

        <section className="ci-card">
          <h2><PieIcon size={17} color="#1a73e8" />Payment Terms</h2>
          <div className="ci-donut small">
            <div>
              <ResponsiveContainer width="100%" height={130}>
                <PieChart>
                  <Pie data={terms.length ? terms : [{ name: 'None', value: 1 }]} dataKey="value" nameKey="name" innerRadius={38} outerRadius={58} startAngle={90} endAngle={-270} stroke="var(--bg-card, #fff)" strokeWidth={2}>
                    {(terms.length ? terms : [{}]).map((_, i) => <Cell key={i} fill={terms.length ? TERM_COLORS[i] : 'var(--border,#e3e8f2)'} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <p><b>{now.list.length}</b><small>Total</small></p>
            </div>
            <ul>{terms.map((t, i) => <li key={t.name}><i style={{ background: TERM_COLORS[i] }} />{t.name}<b>{share(t.value, now.list.length)}%</b></li>)}</ul>
          </div>
        </section>

        <section className="ci-card">
          <h2><CalendarClock size={17} color="#1a73e8" />Upcoming Payment Due</h2>
          <div className="ci-table">
            <table>
              <thead><tr><th>PO No.</th><th>Vendor</th><th>Due Date</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                {upcoming.map((p) => {
                  const state = p.dueDate.slice(0, 10) < todayIso ? ['Overdue', 'bad'] : p.dueDate.slice(0, 10) <= soon ? ['Pending', 'warn'] : ['Upcoming', 'info'];
                  return (
                    <tr key={`${p.id}-${p.poNo}`}>
                      <td>{p.poNo || p.id}</td><td title={p.supplier}>{p.supplier}</td><td>{day(p.dueDate)}</td>
                      <td>{p.valueINR ? formatFull(p.valueINR) : '—'}</td><td><span className={`ci-pill ${state[1]}`}>{state[0]}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!upcoming.length && <p className="ci-empty">No payments are due.</p>}
          </div>
        </section>

        <section className="ci-card">
          <h2><Gauge size={17} color="#1a73e8" />EPCG / Scrip Utilization</h2>
          {[['EPCG Usage', epcg, '#1a62e8'], ['Scrip Usage', scrip, '#22c7b8']].map(([label, u, color]: any) => {
            const p = Math.min(100, share(u.used, u.total));
            return (
              <div key={label} className="ci-use">
                <p><b>{label}</b><b>{u.total ? `${p}%` : '—'}</b></p>
                <i><u style={{ width: `${p}%`, background: color }} /></i>
                <small>{u.total ? `${short(Math.max(0, u.total - u.used))} left of ${short(u.total)}` : 'Nothing entered yet'}</small>
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}

const CSS = `
.ci{width:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;font-size:var(--font-size-body-compact,13px);color:var(--text-primary,#14213d)}
.ci h1,.ci h2,.ci p,.ci ul{margin:0;padding:0;list-style:none}
.ci small{color:var(--text-secondary,#5f6b85);font-size:var(--font-size-chart-label,12px)}
.ci header{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.ci-logo{display:flex;padding:10px;border-radius:12px;background:#e3edff}
.ci h1{margin-right:auto;font-size:var(--font-size-metric,22px);font-weight:800}
.ci-select{position:relative;display:flex;align-items:center;gap:8px;padding:0 12px;height:40px;border-radius:10px;border:1px solid var(--border,#dbe5f6);background:var(--bg-card,#fff);box-shadow:0 2px 6px rgba(21,101,224,.06);font-weight:600}
.ci-select select{appearance:none;border:0!important;outline:0;background:transparent!important;color:inherit!important;font:inherit;padding-right:20px;cursor:pointer}
.ci-select svg:last-child{position:absolute;right:10px;pointer-events:none}
.ci-date{display:flex;align-items:center;gap:8px;padding:0 12px;height:40px;border-radius:10px;border:1px solid var(--border,#dbe5f6);background:var(--bg-card,#fff);box-shadow:0 2px 6px rgba(21,101,224,.06);font-weight:600}
.ci-date input{font:inherit;border:0!important;outline:0;background:transparent!important;color:var(--text-primary,#14213d)!important}
.ci-card{min-width:0;box-sizing:border-box;padding:14px 16px;border-radius:14px;border:1px solid var(--border,#e1e9f7);background:var(--bg-card,#fff);box-shadow:0 3px 12px rgba(21,101,224,.07)}
.ci h2{display:flex;align-items:center;gap:8px;margin-bottom:10px;font-size:var(--font-size-body,15px);font-weight:700}
.ci-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}
.ci-kpi{display:flex;flex-direction:column;gap:6px}
.ci-kpi p{display:flex;align-items:center;gap:8px;font-weight:600}
.ci-kpi p span{display:flex;padding:6px;border-radius:50%}
.ci-kpi b{font-size:var(--font-size-display-large,28px);line-height:1.1}
.ci-kpi small.good{color:#0f9d58;font-weight:700}.ci-kpi small.bad{color:#d92d20;font-weight:700}
.ci-row{display:grid;gap:12px}
.ci-row.a{grid-template-columns:minmax(0,1.75fr) minmax(0,1fr)}
.ci-row.b{grid-template-columns:minmax(0,1fr) minmax(0,.95fr) minmax(0,1.6fr) minmax(0,1fr)}
.ci-legend{display:flex;align-items:center;gap:6px;margin-left:auto;font-weight:600;font-size:var(--font-size-chart-label,12px)}
.ci-legend i,.ci-donut li i{width:11px;height:11px;border-radius:50%;flex:none}
.ci-legend i:nth-of-type(2){margin-left:10px}
.ci-donut{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.ci-donut>div{position:relative;flex:1 1 180px;min-width:0}
.ci-donut>div p{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}
.ci-donut>div p b{font-size:var(--font-size-body,18px)}
.ci-donut ul{flex:1 1 150px}
.ci-donut li{display:flex;align-items:center;gap:8px;padding:6px 0}
.ci-donut li b{margin-left:auto}
.ci-donut.small>div{flex-basis:110px}.ci-donut.small ul{flex-basis:90px}
.ci-donut.small li{padding:4px 0}
.ci-status{display:grid;grid-template-columns:22px 1fr auto 36px;align-items:center;gap:8px;padding:7px 0}
.ci-status div{display:flex;flex-direction:column;gap:3px}
.ci i:has(u){display:block;height:5px;border-radius:5px;background:var(--bg-secondary,#e8eef9)}
.ci u{display:block;height:100%;border-radius:5px}
.ci-status em{font-style:normal;color:var(--text-secondary,#5f6b85);text-align:right}
.ci-table{overflow-x:auto}
.ci table{width:100%;border-collapse:collapse;font-size:var(--font-size-chart-label,12px)}
.ci th,.ci td{padding:7px 6px;text-align:left;border-bottom:1px solid var(--border,#e6ecf8);white-space:nowrap}
.ci th{font-weight:700}
.ci td:nth-child(2){max-width:90px;overflow:hidden;text-overflow:ellipsis}
.ci-pill{padding:2px 10px;border-radius:999px;font-weight:700}
.ci-pill.warn{color:#c25e00;background:#ffe9cf}.ci-pill.info{color:#1565e0;background:#dce9ff}.ci-pill.bad{color:#d92d20;background:#ffe1de}
.ci-empty{padding:16px 0;color:var(--text-secondary,#5f6b85)}
.ci-use{padding:8px 0 12px}
.ci-use p{display:flex;justify-content:space-between;margin-bottom:6px}
.ci-use i{height:9px!important}
@media(max-width:1300px){.ci-row.b{grid-template-columns:repeat(2,minmax(0,1fr))}.ci-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:800px){.ci-row.a,.ci-row.b{grid-template-columns:1fr}.ci-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;