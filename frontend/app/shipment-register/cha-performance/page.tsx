// File: frontend/app/shipment-register/cha-performance/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';

type Agent = { name: string; code: string; shipmentCount: number; totalCharges: number; avgClearanceDays: number | null };

const API = `${BASE_URL}/api/register/cha-performance`;
const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export default function ChaPerformancePage() {
  const { fetchWithAuth } = useAuth();
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchWithAuth(API).then((r) => {
      if (!r.ok) throw new Error();
      return r.json();
    }).then(setAgents).catch(() => setError('Could not load CHA performance. Reload the page to try again.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalCharges = agents?.reduce((n, a) => n + a.totalCharges, 0) ?? 0;
  const withDays = agents?.filter((a) => a.avgClearanceDays != null) ?? [];
  const fastest = withDays.length ? Math.min(...withDays.map((a) => a.avgClearanceDays!)) : null;
  const slowest = withDays.length ? Math.max(...withDays.map((a) => a.avgClearanceDays!)) : null;

  return (
    <main className="cp">
      <style>{CSS}</style>
      <h1>CHA agent performance</h1>
      <p className="cp-sub">Charges and customs clearance speed by CHA agent, across every shipment they handled.</p>
      {error && <p role="alert" className="cp-error">{error}</p>}
      {!error && !agents && <p className="cp-muted">Loading…</p>}
      {agents && !agents.length && <p className="cp-muted">No CHA agent entries yet.</p>}

      {agents && agents.length > 0 && (
        <>
          <div className="cp-tiles">
            <div className="cp-tile"><b>{agents.length}</b><span>CHA agents</span></div>
            <div className="cp-tile"><b>{inr(totalCharges)}</b><span>Total charges</span></div>
            <div className="cp-tile"><b>{fastest ?? '—'}</b><span>Fastest avg. clearance (days)</span></div>
            <div className="cp-tile"><b>{slowest ?? '—'}</b><span>Slowest avg. clearance (days)</span></div>
          </div>

          <section className="cp-card">
            <table>
              <thead>
                <tr>
                  <th>CHA agent</th><th>Vendor code</th><th>Shipments</th>
                  <th>Total charges</th><th>Avg. clearance (BOE → cargo cleared)</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.name}>
                    <td className="cp-name"><UserCheck size={14} /> {a.name}</td>
                    <td>{a.code || '—'}</td>
                    <td>{a.shipmentCount}</td>
                    <td>{inr(a.totalCharges)}</td>
                    <td>{a.avgClearanceDays != null ? `${a.avgClearanceDays} days` : 'Not enough data'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </main>
  );
}

const CSS = `
.cp{width:100%;box-sizing:border-box;padding:4px;color:var(--text-primary,#14213d)}
.cp h1{margin:0 0 4px;font-size:var(--font-size-section-heading);font-weight:800}
.cp-sub{margin:0 0 16px;color:var(--text-secondary,#667085);font-size:var(--font-size-body-compact)}
.cp-error{color:var(--accent-red,#d92d20)}
.cp-muted{color:var(--text-secondary,#667085)}
.cp-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:16px}
.cp-tile{background:var(--bg-card,#fff);border:1px solid var(--border,#d5dbe8);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:2px}
.cp-tile b{font-size:var(--font-size-display);line-height:1.1}
.cp-tile span{color:var(--text-secondary,#667085);font-size:var(--font-size-tiny)}
.cp-card{background:var(--bg-card,#fff);border:1px solid var(--border,#d5dbe8);border-radius:14px;padding:6px 16px;overflow-x:auto}
.cp table{width:100%;border-collapse:collapse;font-size:var(--font-size-body-compact)}
.cp th{text-align:left;padding:10px 8px;color:var(--text-secondary,#667085);border-bottom:1px solid var(--border,#e3e8f2);font-weight:700;white-space:nowrap}
.cp td{padding:10px 8px;border-bottom:1px solid var(--border,#eef1f7)}
.cp-name{display:flex;align-items:center;gap:6px;font-weight:700;white-space:nowrap}
`;
