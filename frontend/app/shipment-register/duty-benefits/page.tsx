// File: frontend/app/shipment-register/duty-benefits/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Ticket } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';

type Licence = {
  no: string; value: number; used: number; remaining: number;
  port?: string | null; lastUsage?: string | null; shipmentCount: number; shipments: string[];
};
type Data = { epcg: Licence[]; scrip: Licence[] };

const API = `${BASE_URL}/api/register/duty-benefits`;
const day = (v?: string | null) => {
  if (!v) return '—';
  const [y, m, d] = String(v).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};
const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export default function DutyBenefitsPage() {
  const { fetchWithAuth } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    fetchWithAuth(API).then((r) => {
      if (!r.ok) throw new Error();
      return r.json();
    }).then(setData).catch(() => setError('Could not load duty benefits. Reload the page to try again.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const table = (title: string, Icon: typeof Award, rows: Licence[], unit: string) => (
    <section className="db-card">
      <h2><Icon size={18} /> {title}</h2>
      {!rows.length && <p className="db-muted">No {title.toLowerCase()} entered yet.</p>}
      {rows.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>{unit} no</th><th>Sanctioned</th><th>Used</th><th>Remaining</th>
              <th>Last usage</th><th>Shipments</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const pct = r.value ? Math.min(100, Math.round((r.used / r.value) * 100)) : 0;
              const low = r.value > 0 && r.remaining / r.value < 0.15;
              return (
                <React.Fragment key={r.no}>
                  <tr className={low ? 'db-low' : ''}>
                    <td className="db-no">{r.no}{r.port ? <small> · {r.port}</small> : null}</td>
                    <td>{inr(r.value)}</td>
                    <td>{inr(r.used)}</td>
                    <td className="db-remaining">
                      {inr(r.remaining)}
                      <div className="db-bar"><i style={{ width: `${pct}%` }} /></div>
                    </td>
                    <td>{day(r.lastUsage)}</td>
                    <td>
                      <button type="button" className="db-link" onClick={() => setOpen(open === r.no ? null : r.no)}>
                        {r.shipmentCount} shipment{r.shipmentCount === 1 ? '' : 's'}
                      </button>
                    </td>
                  </tr>
                  {open === r.no && (
                    <tr className="db-expand">
                      <td colSpan={6}>
                        {r.shipments.map((no) => (
                          <Link key={no} href={`/shipment-register/details?no=${encodeURIComponent(no)}`}>{no}</Link>
                        ))}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );

  return (
    <main className="db">
      <style>{CSS}</style>
      <h1>Duty benefits tracker</h1>
      <p className="db-sub">EPCG and Scrip licences, how much of each has been used, and which shipments drew on them.</p>
      {error && <p role="alert" className="db-error">{error}</p>}
      {!error && !data && <p className="db-muted">Loading…</p>}
      {data && (
        <div className="db-grid">
          {table('EPCG licences', Award, data.epcg, 'EPCG')}
          {table('Scrip licences', Ticket, data.scrip, 'Scrip')}
        </div>
      )}
    </main>
  );
}

const CSS = `
.db{width:100%;box-sizing:border-box;padding:4px;color:var(--text-primary,#14213d)}
.db h1{margin:0 0 4px;font-size:var(--font-size-section-heading);font-weight:800}
.db-sub{margin:0 0 16px;color:var(--text-secondary,#667085);font-size:var(--font-size-body-compact)}
.db-error{color:var(--accent-red,#d92d20)}
.db-muted{color:var(--text-secondary,#667085)}
.db-grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(480px,1fr))}
.db-card{background:var(--bg-card,#fff);border:1px solid var(--border,#d5dbe8);border-radius:14px;padding:14px 16px;overflow-x:auto}
.db-card h2{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:var(--font-size-nav-section)}
.db table{width:100%;border-collapse:collapse;font-size:var(--font-size-body-compact)}
.db th{text-align:left;padding:6px 8px;color:var(--text-secondary,#667085);border-bottom:1px solid var(--border,#e3e8f2);font-weight:700;white-space:nowrap}
.db td{padding:8px;border-bottom:1px solid var(--border,#eef1f7);vertical-align:top}
.db-no small{display:block;color:var(--text-secondary,#667085)}
.db-remaining{min-width:110px}
.db-bar{margin-top:4px;height:5px;border-radius:4px;background:var(--border,#e3e8f2);overflow:hidden}
.db-bar i{display:block;height:100%;background:var(--accent-green,#10b981)}
.db-low .db-bar i{background:var(--accent-red,#d92d20)}
.db-low td:first-child{color:var(--accent-red,#d92d20)}
.db-link{font:inherit;color:var(--accent-blue,#1565e0);background:none;border:0;cursor:pointer;text-decoration:underline}
.db-expand td{background:var(--bg-secondary,#f6f9fc);display:flex;flex-wrap:wrap;gap:8px}
.db-expand a{color:var(--accent-blue,#1565e0);text-decoration:none;font-weight:600}
.db-expand a:hover{text-decoration:underline}
`;
