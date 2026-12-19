// File: frontend/app/shipment-register/Tracker.tsx
'use client';

import React from 'react';
import { Check, Package, Plane, Ship, TrainFront, Truck } from 'lucide-react';

export const STATUSES = ['Pending Shipment', 'In Transit', 'At Port', 'Customs Clearance', 'Arrived'];
export const MODE_ICONS = { Sea: Ship, Air: Plane, Courier: Package, Road: Truck, Train: TrainFront };

export default function Tracker({ status, mode, notes }: { status?: string; mode?: string; notes: (string | undefined)[] }) {
  const at = Math.max(0, STATUSES.indexOf(status ?? ''));
  const Icon = MODE_ICONS[mode as keyof typeof MODE_ICONS] ?? Package;
  const moving = STATUSES[at] === 'In Transit';

  return (
    <div className="trk">
      <style>{CSS}</style>
      <div className="trk-top"><b>Tracking status</b><b>{STATUSES[at]}</b></div>
      <div className="trk-track">
        <div className="trk-line"><i style={{ width: `${at * 25}%` }} /></div>
        <span className={`trk-vehicle${moving ? ' go' : ''}`} style={{ left: `${at * 25}%` }} aria-label={`${mode || 'Shipment'} at ${STATUSES[at]}`}>
          <Icon size={26} style={mode === 'Air' ? { transform: 'rotate(45deg)' } : undefined} />
        </span>
      </div>
      <ol>
        {STATUSES.map((s, i) => (
          <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''}>
            <span>{i < at ? <Check size={14} /> : i + 1}</span>
            <b>{s}</b>
            <small>{notes[i] || '—'}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}

const CSS = `
.trk{background:var(--bg-secondary,#e4ebf5);border:1px solid var(--border,#d5dbe8);border-radius:12px;padding:10px 8px;margin-bottom:18px}
.trk-top{display:flex;justify-content:space-between;padding:0 12px;color:var(--accent-blue,#1565e0)}
.trk-track{position:relative;height:40px;margin:6px 10% 0}
.trk-line{position:absolute;left:0;right:0;bottom:2px;height:4px;border-radius:4px;background:var(--border,#d5dbe8)}
.trk-line i{display:block;height:100%;border-radius:4px;background:var(--accent-green,#10b981)}
.trk-vehicle{position:absolute;bottom:9px;transform:translateX(-50%);color:var(--accent-blue,#1565e0);display:flex;animation:trk-bob 1.6s ease-in-out infinite}
.trk-vehicle.go{animation:trk-go 3s linear infinite}
.trk ol{display:grid;grid-template-columns:repeat(5,1fr);list-style:none;margin:0;padding:0;text-align:center}
.trk li{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:var(--font-size-body-compact);overflow-wrap:anywhere}
.trk li span{display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:var(--bg-card,#fff);border:2px solid var(--border,#d5dbe8);font-size:var(--font-size-micro)}
.trk li.done span{background:var(--accent-green,#10b981);border-color:transparent;color:#fff}
.trk li.now span{background:var(--accent-blue,#1565e0);border-color:transparent;color:#fff}
.trk li.now b{color:var(--accent-blue,#1565e0)}
.trk li small{color:var(--text-secondary,#667085)}
@keyframes trk-go{from{margin-left:0;opacity:.4}15%{opacity:1}85%{opacity:1}to{margin-left:20%;opacity:.4}}
@keyframes trk-bob{50%{margin-bottom:4px}}
@media(max-width:600px){.trk li{font-size:var(--font-size-micro)}.trk-top{font-size:var(--font-size-tiny)}}
@media(prefers-reduced-motion:reduce){.trk-vehicle,.trk-vehicle.go{animation:none}}
`;