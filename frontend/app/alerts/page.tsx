// File: frontend/app/alerts/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, Anchor, ArrowRight, Clock, PackageX } from 'lucide-react';
import {
  type Shipment, useShipments, getDaysUntilDue, getDefaultPoDateRange, hasPoDate,
  isPaymentOverdue, poDateMatchesRange,
} from '../dashboardData';

type Category = 'payment' | 'shipment' | 'delivery';
type Kind = 'overdue' | 'pending' | 'etd' | 'eta';
type Alert = {
  key: string; category: Category; kind: Kind; title: string; shipmentNo: string;
  detail: string; priority: 'High' | 'Medium'; date: string;
};

const READ_KEY = 'alerts-read';
const TABS: ['all' | Category, string][] = [
  ['all', 'All'], ['payment', 'Payment'], ['shipment', 'Shipment'], ['delivery', 'Delivery'],
];
// same icons and colours as the dashboard cards
const ICONS = { overdue: Clock, pending: AlertCircle, etd: PackageX, eta: Anchor };
const TONE = { overdue: '#ef4444', pending: '#ef4444', etd: '#ef4444', eta: '#d97706' };
const BADGE = { High: '#e5202a', Medium: '#c77700' };

const toDate = (v: string) => new Date(`${v.slice(0, 10)}T00:00:00`);
const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const plural = (n: number) => `${n} Day${n === 1 ? '' : 's'}`;

// Same rules as the dashboard's indicator cards
function buildAlerts(shipments: Shipment[], poPayments: Shipment[]): Alert[] {
  const range = getDefaultPoDateRange('year');
  const inRange = (s: Shipment) => hasPoDate(s.poDate) && poDateMatchesRange(s.poDate, range.startDate, range.endDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const passed = (v: string) => !!v && toDate(v) < today;
  const found: Alert[] = [];

  poPayments.filter(inRange).forEach((s) => {
    const overdue = isPaymentOverdue(s);
    if (!overdue && s.paymentStatus !== 'NOT PAID') return;
    const days = getDaysUntilDue(s);
    let title = 'Payment Pending';
    if (overdue) title = days != null && days < 0 ? `Payment Overdue by ${plural(-days)}` : 'Payment Overdue';
    else if (days != null) title = days === 0 ? 'Payment Due Today' : `Payment Due in ${plural(days)}`;
    found.push({
      key: `pay:${s.id}:${s.poNo}:${s.dueDate}:${overdue}`, category: 'payment',
      kind: overdue ? 'overdue' : 'pending', title, shipmentNo: s.id,
      detail: `Payment pending${s.poNo ? ` (PO ${s.poNo})` : ''}`,
      priority: overdue ? 'High' : 'Medium', date: s.dueDate,
    });
  });

  shipments.filter(inRange).forEach((s) => {
    if (s.materialStatus === 'Pending Shipment' && passed(s.etd)) {
      found.push({
        key: `etd:${s.id}:${s.etd}`, category: 'shipment', kind: 'etd', title: 'ETD Passed – Not In Transit',
        shipmentNo: s.id, detail: `Was due to ship on ${fmt(toDate(s.etd))}`, priority: 'High', date: s.etd,
      });
    }
    if (s.materialStatus !== 'Arrived' && passed(s.eta)) {
      found.push({
        key: `eta:${s.id}:${s.eta}`, category: 'delivery', kind: 'eta', title: 'ETA Passed – Not Arrived',
        shipmentNo: s.id, detail: `Expected at ${s.portOfLanding || 'destination'} on ${fmt(toDate(s.eta))}`,
        priority: 'Medium', date: s.eta,
      });
    }
  });

  const rank = { High: 0, Medium: 1 };
  return found.sort((a, b) => rank[a.priority] - rank[b.priority] || (a.date || '9999').localeCompare(b.date || '9999'));
}

export default function AlertsPage() {
  const { shipments, poPayments, ready, error } = useShipments();
  const [read, setRead] = useState<string[]>([]);
  const [tab, setTab] = useState<'all' | Category>('all');
  const alerts = buildAlerts(shipments, poPayments);
  const state = !ready ? 'loading' : error ? 'error' : 'ready';

  useEffect(() => {
    try {
      setRead(JSON.parse(localStorage.getItem(READ_KEY) ?? '[]'));
    } catch { /* storage unavailable: everything shows as unread */ }
  }, []);

  const markRead = (keys: string[]) => {
    const next = Array.from(new Set([...read, ...keys]));
    setRead(next);
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(next));
    } catch { /* kept for this visit only */ }
  };

  const unread = alerts.filter((a) => !read.includes(a.key)).map((a) => a.key);
  const shown = alerts.filter((a) => tab === 'all' || a.category === tab);

  return (
    <main className="al">
      <style>{CSS}</style>
      <h1>Alerts &amp; Notifications</h1>
      <div className="al-bar">
        <div className="al-tabs">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
              {label} ({alerts.filter((a) => id === 'all' || a.category === id).length})
            </button>
          ))}
        </div>
        <button type="button" className="al-mark" disabled={!unread.length} onClick={() => markRead(unread)}>
          Mark All Read <ArrowRight size={16} />
        </button>
      </div>
      {state === 'loading' && <p className="al-note">Loading alerts…</p>}
      {state === 'error' && <p className="al-note" role="alert">Could not load alerts. Reload the page to try again.</p>}
      {state === 'ready' && !shown.length && <p className="al-note">No alerts here right now.</p>}
      <ul>
        {shown.map((a) => {
          const Icon = ICONS[a.kind];
          return (
            <li key={a.key} className={read.includes(a.key) ? 'read' : ''}>
              <Link href={`/shipment-register/entry?no=${encodeURIComponent(a.shipmentNo)}`} onClick={() => markRead([a.key])}>
                <span className="al-icon" style={{ color: TONE[a.kind] }}><Icon size={24} /></span>
                <span className="al-text">
                  <b style={{ color: TONE[a.kind] }}>{a.title}</b>
                  <small>Shipment {a.shipmentNo} – {a.detail}</small>
                </span>
                <time dateTime={a.date}>{a.date ? fmt(toDate(a.date)) : '—'}</time>
                <span className="al-badge" style={{ color: BADGE[a.priority] }}>{a.priority}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

const CSS = `
.al{width:100%;box-sizing:border-box;background:var(--bg-card,#fff);border:1px solid var(--border,#d5dbe8);border-radius:12px;padding:12px 16px;color:var(--text-primary,#14213d)}
.al h1{display:inline-block;margin:0 0 10px;padding:6px 16px;border-radius:8px;background:#0b2559;color:#fff;font-size:var(--font-size-metric)}
.al-bar{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
.al-tabs{display:flex;flex-wrap:wrap;gap:8px}
.al button{font:inherit;font-weight:700;font-size:var(--font-size-body-compact);cursor:pointer}
.al-tabs button{padding:6px 14px;border-radius:8px;border:1px solid var(--border,#d5dbe8);background:var(--bg-secondary,#eef2fa);color:inherit}
.al-tabs button[aria-pressed=true]{background:#1a73e8;border-color:#1a73e8;color:#fff}
.al-mark{display:flex;align-items:center;gap:4px;border:0;background:none;color:var(--accent-blue,#1565e0)}
.al .al-mark:disabled{opacity:.45;cursor:default}
.al ul{list-style:none;margin:10px 0 0;padding:0;}
.al li a{display:grid;grid-template-columns:44px 1fr auto 76px;align-items:center;gap:14px;padding:12px 6px;border-bottom:1px solid var(--border,#e3e8f2);color:inherit;text-decoration:none}
.al li a:hover{background:var(--bg-secondary,#f4f7fd)}
.al li.read .al-icon,.al li.read .al-text,.al li.read time{opacity:.55}
.al-icon{display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;background:color-mix(in srgb,currentColor 11%,transparent)}
.al-text{display:flex;flex-direction:column;gap:4px;min-width:0}
.al-text small,.al time{color:var(--text-secondary,#475067);font-size:var(--font-size-body-compact)}
.al time{font-weight:600}
.al-badge{justify-self:end;padding:3px 12px;border-radius:999px;font-weight:700;font-size:var(--font-size-badge);background:color-mix(in srgb,currentColor 14%,transparent)}
.al-note{margin:14px 0 4px;color:var(--text-secondary,#667085)}
@media(max-width:640px){.al li a{grid-template-columns:44px 1fr auto}.al time{grid-column:2/-1;grid-row:2}}
`;