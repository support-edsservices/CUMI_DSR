// File: frontend/app/analysis/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';

type Row = Record<string, any>;
type Data = Record<string, Row[]>;

const COLORS = ['#1a73e8', '#22b8a7', '#f9ab00', '#a7b4c8'];
const num = (v: unknown) => Number(v) || 0;
const sum = (rows: Row[], ...keys: string[]) => rows.reduce((n, r) => n + keys.reduce((m, k) => m + num(r[k]), 0), 0);
const short = (n: number) =>
  n >= 1e7 ? `₹${(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `₹${(n / 1e3).toFixed(1)}K` : `₹${Math.round(n)}`;
const full = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

// "YYYY-MM" for the month that is `back` months before this one
const monthKey = (back: number) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - back);
  return d.toLocaleDateString('en-CA').slice(0, 7);
};

const termGroup = (term: unknown) => {
  const t = String(term ?? '');
  if (/advance/i.test(t)) return 'Advance';
  const days = /(\d+)\s*days/i.exec(t)?.[1];
  return days ? `${days} Days` : 'Others';
};

function summarise(data: Data, months: number) {
  const byShipment = (section: string, no: string) => (data[section] ?? []).filter((r) => r.ShipmentNo === no);
  const category = new Map((data.Shipment ?? []).map((s) => [s.ShipmentNo, s.Category]));
  const firstMonth = new Map<string, string>(); // shipment -> month of its first PO
  const pos = (data.PurchaseOrder ?? []).filter((p) => category.has(p.ShipmentNo)).map((p) => {
    const month = String(p.POCreatedDate ?? '').slice(0, 7);
    if (month && (!firstMonth.has(p.ShipmentNo) || month < firstMonth.get(p.ShipmentNo)!)) firstMonth.set(p.ShipmentNo, month);
    return {
      month,
      value: num(p.TotalPOValue) * (p.POCurrency === 'INR' ? 1 : num(p.ExchangeRate)),
      term: termGroup(p.PaymentTerms),
      alumina: category.get(p.ShipmentNo) === 'Alumina',
    };
  });

  const period = (from: string, to: string) => {
    const inside = (m?: string) => !!m && m >= from && m <= to;
    const list = pos.filter((p) => inside(p.month));
    let duty = 0;
    let charges = 0;
    firstMonth.forEach((month, no) => {
      if (!inside(month)) return;
      const cha = byShipment('CHAAgent', no);
      duty += sum(byShipment('BillOfEntry', no).filter((b) => b.PaidDate), 'DutyValue');
      charges += sum(cha, 'ClearingCharges', 'DeliveryOrderCharges', 'CFS_AAICharges', 'LocalTransportCharges', 'Storage', 'Demurrage', 'Detention')
        + sum(byShipment('Freight', no), 'ImportFreightCharges')
        + sum(byShipment('LetterOfCredit', no), 'LCOpeningCharges', 'AmendmentCharges');
    });
    return { list, value: list.reduce((n, p) => n + p.value, 0), duty, charges };
  };

  const now = period(monthKey(months - 1), monthKey(0));
  const before = period(monthKey(months * 2 - 1), monthKey(months));

  const trend = Array.from({ length: months }, (_, i) => {
    const key = monthKey(months - 1 - i);
    const rows = now.list.filter((p) => p.month === key);
    return {
      name: new Date(`${key}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short' }),
      Alumina: rows.filter((p) => p.alumina).reduce((n, p) => n + p.value, 0),
      'Non Alumina': rows.filter((p) => !p.alumina).reduce((n, p) => n + p.value, 0),
    };
  });

  // three most common terms, everything else under Others
  const count = new Map<string, number>();
  now.list.forEach((p) => count.set(p.term, (count.get(p.term) ?? 0) + 1));
  const top = Array.from(count).filter(([n]) => n !== 'Others').sort((a, b) => b[1] - a[1]).slice(0, 3);
  const rest = now.list.length - top.reduce((n, [, v]) => n + v, 0);
  const terms = [...top.map(([name, value]) => ({ name, value })), ...(rest ? [{ name: 'Others', value: rest }] : [])];

  return { now, before, trend, terms };
}

function Kpi({ label, value, before }: { label: string; value: number; before: number }) {
  const change = before ? Math.round(((value - before) / before) * 100) : null;
  return (
    <div className="ra-kpi" title={full(value)}>
      <span>{label}<ChevronRight size={16} /></span>
      <b>{short(value)}</b>
      {change === null
        ? <small>No earlier data</small>
        : <small className={change >= 0 ? 'up' : 'down'}>{change >= 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}{Math.abs(change)}%</small>}
    </div>
  );
}

export default function AnalyticsPage() {
  const { fetchWithAuth } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [months, setMonths] = useState(12);

  useEffect(() => {
    fetchWithAuth(`${BASE_URL}/api/analysis`)
      .then((res: Response) => (res.ok ? res.json() : Promise.reject()))
      .then(setData)
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) return <p role="alert">Could not load analytics. Reload the page to try again.</p>;
  if (!data) return <p>Loading analytics…</p>;

  const { now, before, trend, terms } = summarise(data, months);
  const totalPos = now.list.length;

  return (
    <main className="ra">
      <style>{CSS}</style>
      <header>
        <h1>Reports &amp; Analytics</h1>
        <select aria-label="Period" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
          {[12, 6, 3].map((m) => <option key={m} value={m}>Last {m} Months</option>)}
        </select>
      </header>

      <div className="ra-kpis">
        <Kpi label="Import Value" value={now.value} before={before.value} />
        <Kpi label="Duty Paid" value={now.duty} before={before.duty} />
        <Kpi label="Total Charges" value={now.charges} before={before.charges} />
      </div>

      <div className="ra-charts">
        <section>
          <h2>Monthly Import Trend</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={trend} barGap={2}>
              <CartesianGrid vertical={false} stroke="var(--border,#e3e8f2)" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize="var(--font-size-chart-label)" />
              <YAxis tickFormatter={short} axisLine={false} tickLine={false} width={60} fontSize="var(--font-size-chart-label)" />
              <Tooltip formatter={(v: any) => full(Number(v))} />
              <Legend iconType="circle" />
              <Bar dataKey="Alumina" fill="#1a73e8" radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="Non Alumina" fill="#22b8a7" radius={[4, 4, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </section>

        <section>
          <h2>By Payment Terms</h2>
          {totalPos ? (
            <div className="ra-donut">
              <div>
                <ResponsiveContainer width="100%" height={230}>
                  <PieChart>
                    <Pie data={terms} dataKey="value" nameKey="name" innerRadius={70} outerRadius={105} startAngle={90} endAngle={-270} stroke="none">
                      {terms.map((t, i) => <Cell key={t.name} fill={COLORS[i]} />)}
                    </Pie>
                    <Tooltip formatter={(v: any) => `${v} PO(s)`} />
                  </PieChart>
                </ResponsiveContainer>
                <p><b>{totalPos}</b><small>POs</small></p>
              </div>
              <ul>
                {terms.map((t, i) => (
                  <li key={t.name}><i style={{ background: COLORS[i] }} />{t.name}<b>{Math.round((t.value / totalPos) * 100)}%</b></li>
                ))}
              </ul>
            </div>
          ) : <p className="ra-empty">No purchase orders in this period. <Link href="/shipment-register/entry">Add a shipment</Link></p>}
        </section>
      </div>
    </main>
  );
}

const CSS = `
.ra{width:100%;box-sizing:border-box;padding:16px;border-radius:18px;border:1px solid var(--border,#d5e2f8);background:var(--bg-card,#fff);color:var(--text-primary,#14213d);box-shadow:0 6px 24px rgba(21,101,224,.1)}
.ra header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px}
.ra h1{margin:0;padding:8px 18px;border-radius:10px;background:#0b2559;color:#fff;font-size:var(--font-size-metric)}
.ra select{font:inherit;font-weight:700;padding:8px 12px;border-radius:9px;border:1px solid var(--border,#d5dbe8)!important;background:var(--bg-card,#fff)!important;color:var(--text-primary,#14213d)!important}
.ra-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:12px}
.ra-kpi,.ra section{border:1px solid var(--border,#dfe7f5);border-radius:14px;background:var(--bg-card,#fff);box-shadow:0 2px 10px rgba(21,101,224,.07)}
.ra-kpi{display:flex;flex-direction:column;gap:6px;padding:14px 18px}
.ra-kpi span{display:flex;justify-content:space-between;font-weight:600}
.ra-kpi b{font-size:var(--font-size-display-large)}
.ra-kpi small{display:flex;align-items:center;gap:3px;font-weight:700;color:var(--text-secondary,#667085)}
.ra-kpi small.up{color:#0f9d58}.ra-kpi small.down{color:#d92d20}
.ra-charts{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:12px}
.ra section{padding:14px 18px;min-width:0}
.ra h2{margin:0 0 12px;font-size:var(--font-size-body)}
.ra-donut{display:flex;align-items:center;flex-wrap:wrap;gap:12px}
.ra-donut>div{position:relative;flex:1 1 230px;min-width:0}
.ra-donut p{position:absolute;inset:0;margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}
.ra-donut p b{font-size:var(--font-size-display-large)}
.ra-donut ul{flex:1 1 150px;list-style:none;margin:0;padding:0}
.ra-donut li{display:flex;align-items:center;gap:8px;padding:7px 0}
.ra-donut li i{width:12px;height:12px;border-radius:50%}
.ra-donut li b{margin-left:auto}
.ra-empty{color:var(--text-secondary,#667085)}
@media(max-width:900px){.ra-charts{grid-template-columns:1fr}}
`;