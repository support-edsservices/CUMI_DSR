// File: frontend/app/analysis/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Anchor, ClipboardCheck, FileCheck, PackageCheck, Ship, Timer } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import { getDefaultPoDateRange } from '../dashboardData';

type Row = Record<string, any>;
type Data = Record<string, Row[]>;

const PARTS = [
  { key: 'goods', name: 'Goods', color: '#3b82f6' },
  { key: 'duty', name: 'Import duty', color: '#8b5cf6' },
  { key: 'freight', name: 'Freight', color: '#06b6d4' },
  { key: 'handling', name: 'Clearing and handling', color: '#10b981' },
  { key: 'lc', name: 'LC charges', color: '#f59e0b' },
  { key: 'penalty', name: 'Delay charges', color: '#ef4444' },
] as const;

const num = (v: unknown) => Number(v) || 0;
const sum = (rows: Row[], ...keys: string[]) => rows.reduce((n, r) => n + keys.reduce((m, k) => m + num(r[k]), 0), 0);
const earliest = (rows: Row[], ...keys: string[]): string =>
  rows.map((r) => keys.map((k) => r[k]).find(Boolean)).filter(Boolean).map((v) => String(v).slice(0, 10)).sort()[0] ?? '';
const gap = (a: string, b: string) => (a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 864e5) : null);
const money = (n: number) =>
  n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(2)} L` : `₹${Math.round(n).toLocaleString('en-IN')}`;
const share = (yes: number, all: number) => (all ? Math.round((yes / all) * 100) : null);

// One record per shipment with everything the charts need
function summarise(data: Data) {
  const index: Record<string, Record<string, Row[]>> = {};
  Object.entries(data).forEach(([section, rows]) => rows.forEach((r) => {
    ((index[r.ShipmentNo] ??= {})[section] ??= []).push(r);
  }));
  return (data.Shipment ?? []).map((head) => {
    const s = (name: string) => index[head.ShipmentNo]?.[name] ?? [];
    const po = s('PurchaseOrder');
    const cha = s('CHAAgent');
    const grn = s('GRNDocuments');
    const bl = earliest(s('Transport'), 'BLDate', 'BL_MAWBDate');
    const boe = earliest(s('BillOfEntry'), 'BOEDate');
    const cleared = earliest(grn, 'CargoClearanceDate');
    const etd = earliest(po, 'DeliveryDateETD');
    return {
      no: String(head.ShipmentNo),
      category: String(head.Category ?? ''),
      date: earliest(po, 'POCreatedDate'),
      agent: String(cha.find((r) => r.CHAAgentName)?.CHAAgentName ?? 'Not entered'),
      goods: po.reduce((n, p) => n + num(p.TotalPOValue) * (p.POCurrency === 'INR' ? 1 : num(p.ExchangeRate)), 0),
      duty: sum(s('BillOfEntry'), 'DutyValue') || sum(cha, 'ImportDutyCharges'),
      freight: sum(s('Freight'), 'ImportFreightCharges'),
      handling: sum(cha, 'ClearingCharges', 'DeliveryOrderCharges', 'CFS_AAICharges', 'LocalTransportCharges'),
      lc: sum(s('LetterOfCredit'), 'LCOpeningCharges', 'AmendmentCharges'),
      penalty: sum(cha, 'Storage', 'Demurrage', 'Detention'),
      demurrage: sum(cha, 'Demurrage'), detention: sum(cha, 'Detention'), storage: sum(cha, 'Storage'),
      stages: [
        gap(earliest(po, 'POCreatedDate'), earliest(po, 'POAuthDate')),
        gap(earliest(po, 'POAuthDate'), bl),
        gap(bl, boe),
        gap(boe, cleared),
        gap(cleared, earliest(grn, 'GRNDate')),
      ],
      onTime: bl && etd ? bl <= etd : null,
      grn: grn[0],
    };
  });
}

// Licence value counts once per licence number; usage adds up
function balance(rows: Row[], id: string, value: string) {
  const worth = new Map<string, number>();
  rows.filter((r) => r[id]).forEach((r) => worth.set(r[id], Math.max(worth.get(r[id]) ?? 0, num(r[value]))));
  const total = Array.from(worth.values()).reduce((a, b) => a + b, 0);
  return { total, used: sum(rows.filter((r) => r[id]), 'UsageValue') };
}

function Gauge({ label, value, note }: { label: string; value: number | null; note: string }) {
  const color = value === null ? '#8a94a8' : value >= 80 ? '#10b981' : value >= 50 ? '#f59e0b' : '#ef4444';
  return (
    <div className="an-gauge">
      <svg viewBox="0 0 120 120" role="img" aria-label={`${label}: ${value ?? 'no data'} percent`}>
        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--border,#d5dbe8)" strokeWidth="12" />
        <circle cx="60" cy="60" r="50" fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" pathLength={100}
          strokeDasharray={`${value ?? 0} 100`} transform="rotate(-90 60 60)" opacity={value ? 1 : 0} />
        <text x="60" y="68" textAnchor="middle" fontSize="24" fontWeight="800" fill="currentColor">{value === null ? '—' : `${value}%`}</text>
      </svg>
      <b>{label}</b>
      <small>{note}</small>
    </div>
  );
}

export default function AnalysisPage() {
  const { fetchWithAuth } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [range, setRange] = useState(() => getDefaultPoDateRange('year'));
  const [category, setCategory] = useState('');

  useEffect(() => {
    fetchWithAuth(`${BASE_URL}/api/analysis`)
      .then((res: Response) => (res.ok ? res.json() : Promise.reject()))
      .then(setData)
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) return <p role="alert">Could not load the analysis. Check that the analysis API is added, then reload.</p>;
  if (!data) return <p>Loading analysis…</p>;

  const list = summarise(data).filter((s) =>
    (!range.startDate || s.date >= range.startDate) && (!range.endDate || (!!s.date && s.date <= range.endDate))
    && (!category || s.category === category));
  const total = (k: (typeof PARTS)[number]['key'] | 'demurrage' | 'detention' | 'storage') => list.reduce((n, s) => n + s[k], 0);
  const mix = PARTS.map((p) => ({ ...p, value: total(p.key) }));
  const landed = mix.reduce((n, p) => n + p.value, 0);
  const goods = total('goods');
  const penalty = total('penalty');

  const stages = [
    { name: 'PO approval', Icon: ClipboardCheck }, { name: 'Supplier dispatch', Icon: Ship },
    { name: 'Voyage to BOE', Icon: Anchor }, { name: 'Customs clearance', Icon: FileCheck }, { name: 'Warehouse receipt', Icon: PackageCheck },
  ].map((stage, i) => {
    const days = list.map((s) => s.stages[i]).filter((d): d is number => d !== null && d >= 0);
    return { ...stage, count: days.length, days: days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null };
  });
  const slowest = Math.max(0, ...stages.map((s) => s.days ?? 0));

  const months = new Map<string, Row>();
  list.filter((s) => s.date).sort((a, b) => a.date.localeCompare(b.date)).forEach((s) => {
    const key = s.date.slice(0, 7);
    const m = months.get(key) ?? { name: new Date(`${key}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }), duty: 0, freight: 0, handling: 0, lc: 0, penalty: 0 };
    PARTS.slice(1).forEach((p) => { m[p.key] += s[p.key]; });
    months.set(key, m);
  });

  const agents = new Map<string, Row>();
  list.filter((s) => s.penalty > 0).forEach((s) => {
    const a = agents.get(s.agent) ?? { name: s.agent, demurrage: 0, detention: 0, storage: 0 };
    a.demurrage += s.demurrage; a.detention += s.detention; a.storage += s.storage;
    agents.set(s.agent, a);
  });

  const timed = list.filter((s) => s.onTime !== null);
  const grns = list.flatMap((s) => (s.grn ? [s.grn] : []));
  const fta = grns.filter((g) => g.FTAApplicable === 'YES');
  const yes = (rows: Row[], key: string) => rows.filter((r) => r[key] === 'YES').length;
  const benefits = [
    { name: 'EPCG licences', ...balance(data.EPCG ?? [], 'EPCGNo', 'EPCGValue') },
    { name: 'Duty scrips', ...balance(data.ScripDetails ?? [], 'ScripNo', 'ScripValue') },
  ];

  return (
    <main className="an">
      <style>{CSS}</style>
      <section className="an-hero">
        <div className="an-filters">
          <h1>Import cost and speed</h1>
          <input type="date" aria-label="PO date from" value={range.startDate} onChange={(e) => setRange({ ...range, startDate: e.target.value })} />
          <input type="date" aria-label="PO date to" value={range.endDate} onChange={(e) => setRange({ ...range, endDate: e.target.value })} />
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option><option>Alumina</option><option>Non Alumina</option>
          </select>
          <button type="button" onClick={() => setRange({ startDate: '', endDate: '' })}>All dates</button>
        </div>
        <div className="an-big">
          <div><span>Total landed cost</span><b>{money(landed)}</b></div>
          <div><span>Extra on every ₹100 of goods</span><b>{goods ? `₹${(((landed - goods) / goods) * 100).toFixed(1)}` : '—'}</b></div>
          <div className="warn"><span>Lost to delay charges</span><b>{money(penalty)}</b></div>
        </div>
        <div className="an-strip">
          {mix.map((p) => p.value > 0 && <i key={p.key} style={{ flexGrow: p.value, background: p.color }} title={`${p.name}: ${money(p.value)}`} />)}
        </div>
        <ul>{mix.map((p) => <li key={p.key}><i style={{ background: p.color }} />{p.name} <b>{money(p.value)}</b></li>)}</ul>
      </section>

      <section className="an-card wide">
        <h2><Timer size={18} /> Where the days go</h2>
        <div className="an-flow">
          {stages.map(({ name, Icon, days, count }) => {
            const slow = days !== null && days === slowest && slowest > 0;
            return (
              <div key={name} className={slow ? 'slow' : ''}>
                <span><Icon size={26} /></span>
                <strong>{days === null ? '—' : `${days} days`}</strong>
                <b>{name}</b>
                <small>{slow ? 'Slowest stage' : `from ${count} shipment(s)`}</small>
              </div>
            );
          })}
        </div>
      </section>

      <div className="an-grid">
        <section className="an-card">
          <h2>Cost mix above goods value</h2>
          <ResponsiveContainer width="100%" height={270}>
            <PieChart>
              <Pie data={mix.slice(1)} dataKey="value" nameKey="name" innerRadius={60} outerRadius={95} paddingAngle={3} cornerRadius={6}>
                {mix.slice(1).map((p) => <Cell key={p.key} fill={p.color} />)}
              </Pie>
              <Tooltip formatter={(v: any) => money(Number(v))} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </section>

        <section className="an-card">
          <h2>Extra charges by month</h2>
          <ResponsiveContainer width="100%" height={270}>
            <AreaChart data={Array.from(months.values())}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" fontSize={12} />
              <YAxis tickFormatter={money} width={75} fontSize={12} />
              <Tooltip formatter={(v: any) => money(Number(v))} />
              {PARTS.slice(1).map((p) => <Area key={p.key} type="monotone" stackId="a" dataKey={p.key} name={p.name} stroke={p.color} fill={p.color} fillOpacity={0.55} />)}
            </AreaChart>
          </ResponsiveContainer>
        </section>

        <section className="an-card">
          <h2>Delay charges by CHA agent</h2>
          {agents.size ? (
            <ResponsiveContainer width="100%" height={270}>
              <BarChart data={Array.from(agents.values())}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" fontSize={12} />
                <YAxis tickFormatter={money} width={75} fontSize={12} />
                <Tooltip formatter={(v: any) => money(Number(v))} />
                <Legend />
                <Bar dataKey="demurrage" name="Demurrage" stackId="a" fill="#ef4444" maxBarSize={50} />
                <Bar dataKey="detention" name="Detention" stackId="a" fill="#f97316" maxBarSize={50} />
                <Bar dataKey="storage" name="Storage" stackId="a" fill="#f59e0b" maxBarSize={50} />
              </BarChart>
            </ResponsiveContainer>
          ) : <p>No delay charges for these filters.</p>}
        </section>

        <section className="an-card">
          <h2>Duty benefits still unused (all time)</h2>
          {benefits.map((b) => {
            const used = share(Math.min(b.used, b.total), b.total) ?? 0;
            return (
              <div key={b.name} className="an-tank">
                <p><b>{b.name}</b><span>{money(Math.max(0, b.total - b.used))} left of {money(b.total)}</span></p>
                <div><i style={{ width: `${used}%` }} /></div>
                <small>{b.total ? `${used}% used` : 'Nothing entered yet'}</small>
              </div>
            );
          })}
        </section>

        <section className="an-card wide">
          <h2>Reliability and paperwork</h2>
          <div className="an-gauges">
            <Gauge label="Shipped by ETD" value={share(timed.filter((s) => s.onTime).length, timed.length)} note={`${timed.length} shipment(s) checked`} />
            <Gauge label="Original invoice in" value={share(yes(grns, 'SupplierOrigInvoiceReceipt'), grns.length)} note={`${grns.length - yes(grns, 'SupplierOrigInvoiceReceipt')} pending`} />
            <Gauge label="Supplier COA in" value={share(yes(grns, 'SupplierCOAReceipt'), grns.length)} note={`${grns.length - yes(grns, 'SupplierCOAReceipt')} pending`} />
            <Gauge label="FTA received" value={share(yes(fta, 'FTAReceipt'), fta.length)} note={`${fta.length - yes(fta, 'FTAReceipt')} of ${fta.length} pending`} />
          </div>
        </section>
      </div>
    </main>
  );
}

const CSS = `
.an{width:100%;box-sizing:border-box;padding:4px;color:var(--text-primary,#14213d)}
.an-hero{padding:20px 22px;border-radius:18px;margin-bottom:12px;color:#fff;background:linear-gradient(125deg,#0b1f4d,#12458f 60%,#0d6e8c)}
.an-filters{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.an-filters h1{margin:0 auto 0 0;font-size:22px;color:#fff}
.an-filters input,.an-filters select,.an-filters button{font:inherit;padding:6px 10px;border-radius:8px;border:0;background:#fff;color:#14213d}
.an-big{display:flex;flex-wrap:wrap;gap:36px;margin:22px 0 14px}
.an-big div{display:flex;flex-direction:column}
.an-big span{opacity:.85}
.an-big b{font-size:34px}
.an-big .warn b{color:#ffb4ab}
.an-strip{display:flex;gap:2px;height:22px;border-radius:12px;overflow:hidden;background:rgba(255,255,255,.18)}
.an-strip i{min-width:3px}
.an-hero ul{display:flex;flex-wrap:wrap;gap:16px;list-style:none;margin:12px 0 0;padding:0;font-size:13px}
.an-hero li i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}
.an-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr));gap:12px}
.an-card{min-width:0;padding:16px 18px;border-radius:16px;border:1px solid var(--border,#d5dbe8);background:var(--bg-card,#fff)}
.an-card.wide{grid-column:1/-1;margin-bottom:12px}
.an-card h2{display:flex;align-items:center;gap:8px;margin:0 0 14px;font-size:16px}
.an-flow{display:grid;grid-template-columns:repeat(5,1fr)}
.an-flow>div{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center;--c:#1565e0}
.an-flow>div:not(:last-child)::after{content:'';position:absolute;top:30px;left:calc(50% + 36px);width:calc(100% - 72px);border-top:3px dashed var(--border,#c5cde0)}
.an-flow .slow{--c:#e5383b}
.an-flow span{display:flex;align-items:center;justify-content:center;width:62px;height:62px;border-radius:50%;color:#fff;background:var(--c);box-shadow:0 0 0 7px color-mix(in srgb,var(--c) 18%,transparent);margin:0 0 8px}
.an-flow strong{font-size:22px;color:var(--c)}
.an small{color:var(--text-secondary,#667085)}
.an-tank{margin-bottom:24px}
.an-tank p{display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin:0 0 8px}
.an-tank div{height:30px;border-radius:15px;overflow:hidden;background:var(--bg-secondary,#e9eef7)}
.an-tank i{display:block;height:100%;background:linear-gradient(90deg,#0d9488,#34d399)}
.an-gauges{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.an-gauge{display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center}
.an-gauge svg{width:128px;height:128px}
@media(max-width:700px){.an-flow{grid-template-columns:1fr;gap:18px}.an-flow>div::after{display:none}}
`;