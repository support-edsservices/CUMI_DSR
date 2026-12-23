// File: frontend/app/page.tsx
'use client';

/* ─────────────────────────────────────────────────────────────────────────────
   Shipment Dashboard  –  Comprehensive shipment tracking & payment overview
   Reads from the shared store (useShipments), so entries added, edited or
   deleted on the entry / history page show up here straight away.
───────────────────────────────────────────────────────────────────────────── */
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, PieChart, Pie, Legend,
} from 'recharts';
import {
  Package, Ship, AlertCircle, Clock, Search, Plus,
  ChevronLeft, ChevronRight, Anchor, Plane, FileText, X, Filter, PackageX, MoreVertical,
  Download, Maximize2, Wallet, CalendarClock, Users, Globe, Truck, Layers,
  PieChart as PieIcon,
} from 'lucide-react';

import {
  Shipment, MaterialStatus, PaymentStatus, PAYMENT_STATUSES, useShipments,
  formatDMY, getDefaultPoDateRange, hasPoDate, getDaysUntilDue, getPaymentDueDate, getPaymentPeriod,
  getPaymentTermsLabel, isPaymentCalendarEligible, isPaymentOverdue, poDateMatchesRange,
} from './dashboardData';
import { getFinancialYearRange } from '@/data/financialYear';
import { FONT_SIZES } from '@/context/ThemeContext';
import { useNotifications } from '@/context/NotificationContext';

/* ═══════════════════════════════════════════════════════════════════════════
   Helper constants
═══════════════════════════════════════════════════════════════════════════ */
const ACCENT = {
  blue: '#3b82f6',
  green: '#10b981',
  orange: '#f59e0b',
  red: '#ef4444',
  purple: '#8b5cf6',
  teal: '#06b6d4',
} as const;

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#f97316'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const PAYMENT_STATUS_COLOR: Record<PaymentStatus, string> = {
  PAID: ACCENT.green,
  'NOT PAID': ACCENT.red,
  PARTIAL: ACCENT.orange,
  ADVANCE: ACCENT.blue,
  '2 WAY': ACCENT.purple,
  'SR DATE': ACCENT.teal,
  'NO PAYMENT': '#64748b',
};

// Shorter display text for the payment-calendar legend only - the full PaymentStatus values
// used for matching data stay unchanged everywhere else.
const LEGEND_SHORT: Record<string, string> = {
  'NOT PAID': 'UNPAID', ADVANCE: 'ADV', PARTIAL: 'PART',
};

/* ── Colored icon chip placed beside a section heading ── */
function SectionIcon({ icon: Icon, color }: { icon: React.ElementType; color: string }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 26, height: 26, borderRadius: 8, flexShrink: 0,
      background: `${color}1f`, color,
    }}>
      <Icon size={14} />
    </span>
  );
}

const MATERIAL_STATUS_COLOR: Record<MaterialStatus, string> = {
  'In Transit': ACCENT.blue,
  'At Port': ACCENT.orange,
  'Customs Clearance': ACCENT.purple,
  Arrived: ACCENT.green,
  'Pending Shipment': ACCENT.teal,
};

/* ═══════════════════════════════════════════════════════════════════════════
   Excel Export Utility Function with Light Green Headers
═══════════════════════════════════════════════════════════════════════════ */
function exportToExcelWithGreenHeader(shipments: Shipment[], filenamePrefix = 'Shipments_Export') {
  if (!shipments || shipments.length === 0) return;

  const headers = [
    'Shipment ID',
    'Supplier',
    'Country',
    'Material Name',
    'Material ID',
    'CHA Agent',
    'PO No',
    'PO Date',
    'Invoice No',
    'Invoice Date',
    'Proforma Invoice No',
    'BL No',
    'BL Date',
    'Mode of Shipment',
    'Payment Terms',
    'Due Date',
    'Payment Status',
    'Material Status',
    'Port of Loading',
    'Port of Landing',
    'Warehouse',
  ];

  const dataRows = shipments.map(s => {
    const dueDate = getPaymentDueDate(s);
    return [
      s.id,
      s.supplier || '',
      s.country || '',
      s.material || '',
      s.materialId || 'IC',
      s.cha || '',
      s.poNo || '',
      s.poDate ? formatDMY(s.poDate) : '',
      s.invoiceNo || '',
      s.invoiceDate ? formatDMY(s.invoiceDate) : '',
      s.proformaInvoiceNo || '',
      s.blNo || '',
      s.blDate ? formatDMY(s.blDate) : '',
      s.modeOfShipment || '',
      getPaymentTermsLabel(s),
      dueDate ? formatDMY(dueDate) : '',
      s.paymentStatus || '',
      s.materialStatus || '',
      s.portOfLoading || '',
      s.portOfLanding || '',
      s.warehouseName || '',
    ];
  });

  const headerHtml = headers.map(h => 
    `<th style="background-color: #D1E7DD; color: #0F5132; font-weight: bold; border: 1px solid #A3CFBB; padding: 8px; text-align: left;">${h}</th>`
  ).join('');

  const bodyHtml = dataRows.map(row => 
    `<tr>${row.map(cell => `<td style="border: 1px solid #DEE2E6; padding: 6px;">${String(cell).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</td>`).join('')}</tr>`
  ).join('');

  const excelTable = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>Shipments Data</x:Name>
                <x:WorksheetOptions>
                  <x:DisplayGridlines/>
                </x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
        <meta http-equiv="content-type" content="text/plain; charset=UTF-8"/>
      </head>
      <body>
        <table style="border-collapse: collapse; font-family: Calibri, sans-serif;">
          <thead>
            <tr>${headerHtml}</tr>
          </thead>
          <tbody>
            ${bodyHtml}
          </tbody>
        </table>
      </body>
    </html>
  `;

  const blob = new Blob([excelTable], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.xls`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/* ═══════════════════════════════════════════════════════════════════════════
   Recharts custom tooltip
═══════════════════════════════════════════════════════════════════════════ */
function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: 'var(--bg-card)', border: '1px solid var(--border)',
      borderRadius: 8, padding: '0.55rem 0.875rem',
      fontSize: FONT_SIZES.chartTooltip, boxShadow: 'var(--card-shadow)',
      zIndex: 100,
    }}>
      <div style={{ fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>{label || payload[0].name}</div>
      {payload.map((p: any) => (
        <div key={p.name} style={{ color: p.color || p.fill, display: 'flex', gap: 8, lineHeight: 1.7 }}>
          <span style={{ color: 'var(--text-muted)' }}>{p.name}:</span>
          <span style={{ fontWeight: 700 }}>{Number(p.value).toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Fullscreen Chart Modal Container Component
═══════════════════════════════════════════════════════════════════════════ */
function FullscreenChartModal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 2000, padding: '1.5rem',
    }}>
      <div className="card fade-up" style={{
        width: '90vw', height: '85vh', display: 'flex', flexDirection: 'column',
        background: 'var(--bg-card)', border: '1px solid var(--border)',
        boxShadow: '0 25px 60px rgba(0,0,0,0.6)', padding: '1.5rem',
        borderRadius: 14,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Maximize2 size={18} color={ACCENT.blue} />
            <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              {title} (Full Screen View)
            </h3>
          </div>
          <button onClick={onClose} style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--border)',
            borderRadius: 8, color: 'var(--text-muted)', cursor: 'pointer', padding: 8,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <X size={22} />
          </button>
        </div>
        <div style={{ flex: 1, minHeight: 0, width: '100%' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Date helpers
═══════════════════════════════════════════════════════════════════════════ */
function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

function toLocalDate(v: unknown): Date | null {
  if (!v) return null;
  if (typeof v === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  const d = v instanceof Date ? v : new Date(String(v));
  return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/* ═══════════════════════════════════════════════════════════════════════════
   Interactive Additional Parameters Dropdown Menu
═══════════════════════════════════════════════════════════════════════════ */
function ActionMenu({ shipment: s }: { shipment: Shipment }) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={menuRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        style={{
          background: isOpen ? 'var(--bg-card)' : 'transparent',
          border: '1px solid var(--border)',
          borderRadius: 6,
          padding: '4px 6px',
          cursor: 'pointer',
          color: 'var(--text-primary)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        title="Toggle additional shipment details"
        aria-expanded={isOpen}
      >
        <MoreVertical size={16} />
      </button>

      {isOpen && (
        <div
          style={{
            position: 'absolute', right: 0, top: '2.2rem',
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius: 8, boxShadow: '0 10px 25px rgba(0,0,0,0.3)',
            padding: '0.85rem', zIndex: 100, width: 280,
            textAlign: 'left', fontSize: 'var(--font-size-compact)',
            color: 'var(--text-primary)',
          }}
        >
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            fontWeight: 800, marginBottom: 6, borderBottom: '1px solid var(--border)',
            paddingBottom: 4, color: ACCENT.blue,
          }}>
            <span>Additional Parameters</span>
            <button
              onClick={() => setIsOpen(false)}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0, display: 'flex' }}
              title="Close parameter list"
            >
              <X size={14} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 4 }}>
            <div><strong>Material ID:</strong> {s.materialId || 'IC'}</div>
            <div><strong>Material:</strong> {s.material || '—'}</div>
            <div><strong>Mode of Shipment:</strong> {s.modeOfShipment}</div>
            {s.proformaInvoiceNo && (
              <>
                <div><strong>Proforma Invoice No:</strong> {s.proformaInvoiceNo}</div>
                <div><strong>Proforma Invoice Date:</strong> {s.proformaInvoiceDate ? formatDMY(s.proformaInvoiceDate) : '—'}</div>
              </>
            )}
            <div><strong>Port of Loading:</strong> {s.portOfLoading || '—'}</div>
            <div><strong>Port of Landing:</strong> {s.portOfLanding || '—'}</div>
            <div><strong>CHA Agent:</strong> {s.cha || '—'}</div>
            <div><strong>BOE No:</strong> {s.boeNo || '—'}</div>
            <div><strong>BOE Date:</strong> {s.boeDate ? formatDMY(s.boeDate) : '—'}</div>
            <div><strong>Bank Ref:</strong> {s.bankReferenceNo || '—'}</div>
            {/* <div><strong>Lead Time:</strong> {s.leadTime} days</div> */}
            {s.docsFolderPath && <div><strong>Folder:</strong> {s.docsFolderPath}</div>}
            {s.link && (
              <div style={{ marginTop: 4 }}>
                <a
                  href={s.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: ACCENT.blue, fontWeight: 700, textDecoration: 'none' }}
                >
                  Open Document →
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   KPI Stat Card Component
═══════════════════════════════════════════════════════════════════════════ */
function KpiCard({
  icon: Icon, label, value, total, color, delay, pulsing, onClick,
}: {
  icon: React.ElementType; label: string; value: number; total: number;
  color: string; delay: number; pulsing?: boolean; onClick?: () => void;
}) {
  const pct = Math.min((value / Math.max(total, 1)) * 100, 100);
  return (
    <div
      className="stat-card fade-up"
      onClick={onClick}
      style={{
        animationDelay: `${delay}s`,
        cursor: onClick ? 'pointer' : 'default',
        transition: 'transform 0.15s ease, box-shadow 0.15s ease',
      }}
      onMouseEnter={e => {
        if (onClick) {
          (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)';
          (e.currentTarget as HTMLElement).style.boxShadow = `0 10px 28px ${color}2A`;
        }
      }}
      onMouseLeave={e => {
        if (onClick) {
          (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
          (e.currentTarget as HTMLElement).style.boxShadow = 'var(--card-shadow)';
        }
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.75rem' }}>
        <div style={{
          width: 34, height: 34, borderRadius: 10, flexShrink: 0,
          background: `${color}20`, border: `1px solid ${color}3a`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon size={17} color={color} className={pulsing ? 'pulse' : ''} />
        </div>
        <span title={label} style={{
          fontSize: 'var(--font-size-body-small)', fontWeight: 700,
          color: 'var(--text-primary)', textAlign: 'left',
          minWidth: 0, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          {label}
        </span>
      </div>
      <div className={pulsing ? 'pulse' : ''} style={{
        fontSize: 'var(--font-size-display)', fontWeight: 800,
        color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1,
      }}>
        {value}
      </div>
      <div style={{
        marginTop: '0.625rem', height: 4, borderRadius: 2,
        background: 'var(--bg-secondary)', overflow: 'hidden',
      }}>
        <div style={{
          height: '100%', borderRadius: 2, width: `${pct}%`,
          background: color, transition: 'width 0.6s ease',
        }} />
      </div>
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginTop: '0.25rem', fontSize: 'var(--font-size-compact)',
        color: 'var(--text-muted)',
      }}>
        <span>{pct.toFixed(0)}% of total</span>
        {onClick && <span style={{ color: ACCENT.blue, fontWeight: 700 }}>View details →</span>}
      </div>
    </div>
  );
}

/* ── Generic Modal Dialog Box: Exports ONLY the modal's filtered items ── */
function ShipmentListModal({
  title,
  shipments,
  onClose,
  color = ACCENT.blue,
  unitLabel = 'Shipment',
}: {
  title: string;
  shipments: Shipment[];
  onClose: () => void;
  color?: string;
  unitLabel?: string;
}) {
  const [colFilters, setColFilters] = useState({
    shipmentId: '',
    supplierCountry: '',
    materialId: '',
    cha: '',
    poDate: '',
    invoiceDate: '',
    blDate: '',
    paymentTerms: '',
    etdEta: '',
    dueDate: '',
    paymentStatus: '',
    materialStatus: '',
  });

  const handleFilterChange = (col: keyof typeof colFilters, val: string) => {
    setColFilters(prev => ({ ...prev, [col]: val.toLowerCase() }));
  };

  const hasActiveFilter = Object.values(colFilters).some(v => v.trim().length > 0);

  const filteredModalShipments = useMemo(() => {
    return shipments.filter(s => {
      const shipmentIdStr = s.id.toLowerCase();
      const supplierCountryStr = `${s.supplier || ''} ${s.country || ''} ${s.portOfLoading || ''}`.toLowerCase();
      const materialIdStr = `${s.material || ''} ${s.materialId || 'IC'}`.toLowerCase();
      const chaStr = (s.cha || '').toLowerCase();
      const poDateStr = `${s.poNo} ${s.poDate ? formatDMY(s.poDate) : ''}`.toLowerCase();
      const invoiceDateStr = (
        `${s.invoiceNo} ${s.invoiceDate ? formatDMY(s.invoiceDate) : ''} ` +
        `${s.proformaInvoiceNo ?? ''} ${s.proformaInvoiceDate ? formatDMY(s.proformaInvoiceDate) : ''}`
      ).toLowerCase();
      const blDateStr = `${s.blNo || ''} ${s.blDate ? formatDMY(s.blDate) : ''}`.toLowerCase();
      const paymentTermsStr = getPaymentTermsLabel(s).toLowerCase();
      const paymentStatusStr = s.paymentStatus.toLowerCase();
      const materialStatusStr = s.materialStatus.toLowerCase();
      const etdEtaStr = `${s.etd ? formatDMY(s.etd) : ''} ${s.eta ? formatDMY(s.eta) : ''} ${s.arrivedDate ? formatDMY(s.arrivedDate) : ''}`.toLowerCase();
      const dueDate = getPaymentDueDate(s);
      const dueDateStr = dueDate ? formatDMY(dueDate).toLowerCase() : '';

      return (
        shipmentIdStr.includes(colFilters.shipmentId) &&
        supplierCountryStr.includes(colFilters.supplierCountry) &&
        materialIdStr.includes(colFilters.materialId) &&
        chaStr.includes(colFilters.cha) &&
        poDateStr.includes(colFilters.poDate) &&
        invoiceDateStr.includes(colFilters.invoiceDate) &&
        blDateStr.includes(colFilters.blDate) &&
        paymentTermsStr.includes(colFilters.paymentTerms) &&
        etdEtaStr.includes(colFilters.etdEta) &&
        dueDateStr.includes(colFilters.dueDate) &&
        paymentStatusStr.includes(colFilters.paymentStatus) &&
        materialStatusStr.includes(colFilters.materialStatus)
      );
    });
  }, [shipments, colFilters]);

  const inputFilterStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.25rem 0.4rem',
    marginTop: '0.35rem',
    fontSize: 'var(--font-size-compact)',
    background: 'var(--bg-card)',
    border: '1px solid var(--border)',
    borderRadius: 4,
    color: 'var(--text-primary)',
    outline: 'none',
    boxSizing: 'border-box',
    fontWeight: 400,
    textTransform: 'none',
  };

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: '1rem',
    }}>
      <div className="card fade-up" style={{
        width: '95vw', height: '90vh', display: 'flex', flexDirection: 'column',
        background: 'var(--bg-card)', borderLeft: `6px solid ${color}`,
        border: '1px solid var(--border)',
        boxShadow: '0 20px 50px rgba(0,0,0,0.5)', padding: '1.25rem',
        borderRadius: 12,
      }}>
        {/* Modal Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              {title}
            </h3>
            <span style={{
              fontSize: 'var(--font-size-compact)', fontWeight: 800, padding: '3px 12px', borderRadius: 12,
              background: `${color}20`, color: color,
            }}>
              {filteredModalShipments.length} / {shipments.length} {shipments.length === 1 ? unitLabel : `${unitLabel}s`}
            </span>
            {hasActiveFilter && (
              <button
                onClick={() => setColFilters({
                  shipmentId: '', supplierCountry: '', materialId: '', cha: '',
                  poDate: '', invoiceDate: '', blDate: '', paymentTerms: '',
                  etdEta: '', dueDate: '', paymentStatus: '', materialStatus: '',
                })}
                style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                  borderRadius: 6, padding: '0.25rem 0.5rem', cursor: 'pointer',
                  fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)',
                  fontWeight: 600,
                }}
              >
                Reset Column Search
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            {/* EXPORTS ONLY THIS MODAL'S FILTERED SHIPMENTS */}
            <button
              onClick={() => exportToExcelWithGreenHeader(filteredModalShipments, title.replace(/[^a-zA-Z0-9]/g, '_'))}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                background: '#198754', color: '#fff', border: 'none',
                borderRadius: 6, padding: '0.4rem 0.8rem', cursor: 'pointer',
                fontSize: 'var(--font-size-compact)', fontWeight: 700,
                boxShadow: `0 2px 6px rgba(25, 135, 84, 0.4)`,
              }}
              title="Export current dialog box data to Excel with light green headers"
            >
              <Download size={15} />
              Export Excel
            </button>
            <button onClick={onClose} style={{
              background: 'var(--bg-secondary)', border: '1px solid var(--border)',
              borderRadius: 6, color: 'var(--text-muted)', cursor: 'pointer', padding: 6,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Modal Body Table */}
        <div style={{ overflow: 'auto', flex: 1, border: '1px solid var(--border)', borderRadius: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--font-size-body-small)' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg-secondary)', position: 'sticky', top: 0, zIndex: 2 }}>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  Sh. No
                  <input type="text" placeholder="Filter..." value={colFilters.shipmentId} onChange={e => handleFilterChange('shipmentId', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  Vendor Name & Country [Port]
                  <input type="text" placeholder="Filter..." value={colFilters.supplierCountry} onChange={e => handleFilterChange('supplierCountry', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  Material Name & ID
                  <input type="text" placeholder="Filter..." value={colFilters.materialId} onChange={e => handleFilterChange('materialId', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  CHA Clearance Agent
                  <input type="text" placeholder="Filter..." value={colFilters.cha} onChange={e => handleFilterChange('cha', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  PO & Date
                  <input type="text" placeholder="Filter..." value={colFilters.poDate} onChange={e => handleFilterChange('poDate', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  Invoice & Date
                  <input type="text" placeholder="Filter..." value={colFilters.invoiceDate} onChange={e => handleFilterChange('invoiceDate', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  BL & Date
                  <input type="text" placeholder="Filter..." value={colFilters.blDate} onChange={e => handleFilterChange('blDate', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  ETD / ETA / Arrival
                  <input type="text" placeholder="Filter..." value={colFilters.etdEta} onChange={e => handleFilterChange('etdEta', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  Payment Terms
                  <input type="text" placeholder="Filter..." value={colFilters.paymentTerms} onChange={e => handleFilterChange('paymentTerms', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  Due Date
                  <input type="text" placeholder="Filter..." value={colFilters.dueDate} onChange={e => handleFilterChange('dueDate', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  PRW Status
                  <input type="text" placeholder="Filter..." value={colFilters.paymentStatus} onChange={e => handleFilterChange('paymentStatus', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  Material Status
                  <input type="text" placeholder="Filter..." value={colFilters.materialStatus} onChange={e => handleFilterChange('materialStatus', e.target.value)} style={inputFilterStyle} />
                </th>
                <th style={{ padding: '0.625rem 0.75rem', textAlign: 'center', fontWeight: 700, color: 'var(--text-muted)', fontSize: 'var(--font-size-label)', textTransform: 'uppercase' }}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredModalShipments.length === 0 ? (
                <tr>
                  <td colSpan={13} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-body)' }}>
                    {shipments.length === 0
                      ? 'No shipments match this criteria.'
                      : 'No shipments match the applied column search filters.'}
                  </td>
                </tr>
              ) : (
                filteredModalShipments.map((s, idx) => (
                  <tr key={`${s.id}-${s.poNo}-${idx}`} style={{ borderBottom: '1px solid var(--border)', background: idx % 2 === 1 ? 'var(--bg-secondary)' : 'transparent' }}>
                    <td style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--accent-blue)' }}>{s.id}</td>
                    <td style={{ padding: '0.625rem 0.75rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      <div>{s.supplier}</div>
                      <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)', marginTop: 2 }}>
                        {s.country || '—'} {s.portOfLoading ? `[${s.portOfLoading}]` : ''}
                      </div>
                    </td>
                    <td style={{ padding: '0.625rem 0.75rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                      <div>{s.material || '—'}</div>
                      <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)', marginTop: 2 }}>ID: {s.materialId || 'IC'}</div>
                    </td>
                    <td style={{ padding: '0.625rem 0.75rem', color: 'var(--text-primary)', fontWeight: 600 }}>{s.cha || '—'}</td>
                    <td style={{ padding: '0.625rem 0.75rem', color: 'var(--text-secondary)' }}>
                      <div>{s.poNo}</div>
                      <div style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>{s.poDate ? formatDMY(s.poDate) : '—'}</div>
                    </td>
                    <td style={{ padding: '0.625rem 0.75rem', color: 'var(--text-secondary)' }}>
                      <div>{s.invoiceNo}</div>
                      <div style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>{s.invoiceDate ? formatDMY(s.invoiceDate) : '—'}</div>
                      {s.proformaInvoiceNo && (
                        <div style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>
                          Proforma: {s.proformaInvoiceNo} · {formatDMY(s.proformaInvoiceDate) || '—'}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '0.625rem 0.75rem', color: 'var(--text-secondary)' }}>
                      <div>{s.blNo || '—'}</div>
                      <div style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>{s.blDate ? formatDMY(s.blDate) : '—'}</div>
                    </td>
                    <td style={{ padding: '0.625rem 0.75rem', color: 'var(--text-secondary)' }}>
                      <div>ETD: {s.etd ? formatDMY(s.etd) : '—'}</div>
                      <div>ETA: {s.eta ? formatDMY(s.eta) : '—'}</div>
                      {s.arrivedDate && <div>Arrived: {formatDMY(s.arrivedDate)}</div>}
                    </td>
                    <td style={{ padding: '0.625rem 0.75rem', fontWeight: 600, color: 'var(--text-primary)' }}>{getPaymentTermsLabel(s)}</td>
                    <td style={{ padding: '0.625rem 0.75rem', color: 'var(--text-secondary)' }}>
                      {getPaymentDueDate(s) ? formatDMY(getPaymentDueDate(s)) : '—'}
                    </td>
                    <td style={{ padding: '0.625rem 0.75rem' }}>
                      <span style={{
                        display: 'inline-block', padding: '3px 8px', borderRadius: 8,
                        background: `${PAYMENT_STATUS_COLOR[s.paymentStatus]}18`, color: PAYMENT_STATUS_COLOR[s.paymentStatus],
                        fontWeight: 800, fontSize: 'var(--font-size-tiny)',
                      }}>
                        {s.paymentStatus}
                      </span>
                    </td>
                    <td style={{ padding: '0.625rem 0.75rem' }}>
                      <span style={{
                        display: 'inline-block', padding: '3px 8px', borderRadius: 8,
                        background: `${MATERIAL_STATUS_COLOR[s.materialStatus]}18`, color: MATERIAL_STATUS_COLOR[s.materialStatus],
                        fontWeight: 800, fontSize: 'var(--font-size-tiny)',
                      }}>
                        {s.materialStatus}
                      </span>
                    </td>
                    <td style={{ padding: '0.625rem 0.75rem', textAlign: 'center' }}>
                      <ActionMenu shipment={s} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ── Calendar View with a Month-wise tab: mode="payment" groups by due date, mode="eta" by arrival ── */
function PaymentCalendar({ mode, data, selectedDate, onSelectDate, onOpenList }: {
  mode: 'payment' | 'eta'; data: Shipment[]; selectedDate: Date | null; onSelectDate: (d: Date) => void;
  onOpenList: (title: string, items: Shipment[], color: string, unitLabel?: string) => void;
}) {
  const [calDate, setCalDate] = useState(() => new Date());
  const [view, setView] = useState<'calendar' | 'months'>('calendar');
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const isPayment = mode === 'payment';
  const WORDS = isPayment
    ? { pending: 'Pending', finished: 'Paid', late: 'Overdue' }
    : { pending: 'Expected', finished: 'Arrived', late: 'Delayed' };
  const MEANING = isPayment
    ? { pending: 'Not paid yet, due date not passed', finished: 'Paid', late: 'Not paid and past the due date' }
    : { pending: 'ETA not reached yet', finished: 'Arrived', late: 'ETA passed, not yet arrived' };
  const KINDS = ['pending', 'finished', 'late'] as const;
  const KIND_COLOR = { pending: ACCENT.orange, finished: ACCENT.green, late: ACCENT.red };
  const [fyYear, setFyYear] = useState(() => (today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1));

  // Finished = paid (payments) or arrived (ETA). Everything else is pending.
  const isFinished = (s: Shipment) => (isPayment ? s.paymentStatus === 'PAID' : s.materialStatus === 'Arrived');

  const dated = useMemo(() => data
    .map(s => ({ s, date: isPayment ? (isPaymentCalendarEligible(s) ? getPaymentDueDate(s) : null) : toLocalDate(s.eta) }))
    .filter((x): x is { s: Shipment; date: Date } => x.date !== null), [data, isPayment]);

  const dayMap = useMemo(() => {
    const map = new Map<number, Shipment[]>();
    dated.forEach(({ s, date }) => {
      if (date.getFullYear() === year && date.getMonth() === month) {
        map.set(date.getDate(), [...(map.get(date.getDate()) ?? []), s]);
      }
    });
    return map;
  }, [dated, year, month]);

  type MonthStat = { year: number; month: number; pending: Shipment[]; finished: Shipment[]; late: Shipment[] };
  const monthStats = useMemo(() => {
    const map = new Map<string, MonthStat>();
    const entry = (y: number, m: number) => {
      const key = `${y}-${m}`;
      if (!map.has(key)) map.set(key, { year: y, month: m, pending: [], finished: [], late: [] });
      return map.get(key)!;
    };
    entry(today.getFullYear(), today.getMonth()); // this month is always listed
    dated.forEach(({ s, date }) => {
      const stat = entry(date.getFullYear(), date.getMonth());
      if (isFinished(s)) stat.finished.push(s);
      else if (isPayment ? isPaymentOverdue(s) : date < todayStart) stat.late.push(s);
      else stat.pending.push(s);
    });
    return Array.from(map.values()).sort((a, b) => a.year - b.year || a.month - b.month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dated, isPayment]);

  const shown = monthStats.find(m => m.year === year && m.month === month);
  const fyMonths: MonthStat[] = Array.from({ length: 12 }, (_, i) => {
    const m = (3 + i) % 12; // April first
    const y = fyYear + (3 + i >= 12 ? 1 : 0);
    return monthStats.find(x => x.year === y && x.month === m) ?? { year: y, month: m, pending: [], finished: [], late: [] };
  });
  const label = (y: number, m: number) => new Date(y, m, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const open = (kind: 'pending' | 'finished' | 'late', stat: MonthStat) => {
    const items = stat[kind];
    if (!items.length) return;
    const names = isPayment
      ? { pending: 'Pending payments', finished: 'Paid payments', late: 'Overdue payments' }
      : { pending: 'Expected arrivals', finished: 'Arrived shipments', late: 'Delayed arrivals (ETA passed)' };
    onOpenList(`${names[kind]} – ${label(stat.year, stat.month)}`, items, KIND_COLOR[kind], isPayment ? 'PO' : 'Shipment');
  };

  const cells: (number | null)[] = [
    ...Array(getFirstDayOfMonth(year, month)).fill(null),
    ...Array.from({ length: getDaysInMonth(year, month) }, (_, i) => i + 1),
  ];
  const legend: [string, string][] = isPayment
    ? PAYMENT_STATUSES.filter(st => st !== 'NO PAYMENT').map(st => [st, PAYMENT_STATUS_COLOR[st]])
    : [['ETA Arrived', ACCENT.green], ['ETA Pending', ACCENT.red]];
  const navStyle: React.CSSProperties = {
    background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 6,
    cursor: 'pointer', padding: '0.25rem', display: 'flex', color: 'var(--text-secondary)',
  };
  const tabStyle = (active: boolean): React.CSSProperties => ({
    padding: '0.22rem 0.55rem', border: 'none', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit',
    fontSize: 'var(--font-size-micro)', fontWeight: 700, whiteSpace: 'nowrap',
    background: active ? ACCENT.blue : 'transparent', color: active ? '#fff' : 'var(--text-secondary)',
  });
  const chip = (text: string, count: number, color: string, onClick: () => void): React.ReactNode => (
    <button
      type="button" onClick={onClick} disabled={!count}
      style={{
        padding: '2px 8px', borderRadius: 10, border: 'none', fontFamily: 'inherit', whiteSpace: 'nowrap',
        background: `${color}${count ? '20' : '10'}`, color: count ? color : 'var(--text-muted)',
        fontSize: 'var(--font-size-micro)', fontWeight: 800, cursor: count ? 'pointer' : 'default',
      }}
    >
      {text}: {count}
    </button>
  );

  const PC_CSS = `
    .pc-wrap{container-type:inline-size;flex:1;display:flex;flex-direction:column;min-height:0}
    .pc-grid{flex:1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:minmax(66px,1fr);gap:8px}
    @container (max-width:430px){.pc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
    .pc-cell{display:flex;flex-direction:column;justify-content:center;gap:6px;box-sizing:border-box;min-width:0;padding:6px 8px;border-radius:10px;border:1px solid var(--border);background:var(--bg-card);cursor:pointer;transition:border-color .15s,box-shadow .15s}
    .pc-cell:hover{border-color:#3b82f6;box-shadow:0 2px 8px rgba(59,130,246,.18)}
    .pc-cell.now{padding:5px 7px;border:2px solid #3b82f6;background:rgba(59,130,246,.06)}
    .pc-nums{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
    .pc-num{padding:3px 0;border:none;border-radius:6px;background:transparent;color:var(--text-muted);font:inherit;font-size:var(--font-size-body-small);font-weight:800;cursor:default}
    .pc-num.on{cursor:pointer}
    .pc-num.on:hover{filter:brightness(.95)}
  `;

  return (
    <div className="card fade-up delay-2" style={{ padding: '1.125rem', minWidth: 0, width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxSizing: 'border-box' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <SectionIcon icon={isPayment ? Wallet : CalendarClock} color={isPayment ? ACCENT.blue : ACCENT.teal} />
            <div className="section-title" style={{ margin: 0 }}>{isPayment ? 'Payment Calendar' : 'ETA Calendar'}</div>
          </div>
          <div role="tablist" style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-card)' }}>
            <button role="tab" aria-selected={view === 'calendar'} onClick={() => setView('calendar')} style={tabStyle(view === 'calendar')}>Calendar</button>
            <button role="tab" aria-selected={view === 'months'} onClick={() => setView('months')} style={tabStyle(view === 'months')}>Monthly</button>
          </div>
        </div>

        {view === 'calendar' ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'nowrap', gap: 4 }}>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'nowrap', minWidth: 0 }}>
                {KINDS.map(k => (
                  <React.Fragment key={k}>{chip(WORDS[k], shown?.[k].length ?? 0, KIND_COLOR[k], () => shown && open(k, shown))}</React.Fragment>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flex: 'none' }}>
                <button onClick={() => setCalDate(new Date(year, month - 1, 1))} aria-label="Previous month" style={navStyle}>
                  <ChevronLeft size={14} />
                </button>
                <span style={{ fontSize: 'var(--font-size-compact)', fontWeight: 700, color: 'var(--text-primary)', minWidth: 62, textAlign: 'center', whiteSpace: 'nowrap' }}>
                  {calDate.toLocaleString('en-US', { month: 'short', year: 'numeric' })}
                </span>
                <button onClick={() => setCalDate(new Date(year, month + 1, 1))} aria-label="Next month" style={navStyle}>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2 }}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(w => (
                <div key={w} style={{ textAlign: 'center', fontSize: 'var(--font-size-compact)', fontWeight: 700, color: 'var(--text-muted)', padding: '0.25rem 0' }}>{w}</div>
              ))}
              {cells.map((day, idx) => {
                if (day === null) return <div key={`empty-${idx}`} />;
                const items = dayMap.get(day) ?? [];
                const cellDate = new Date(year, month, day);
                const isToday = isSameDay(today, cellDate);
                const isSelected = selectedDate ? isSameDay(selectedDate, cellDate) : false;
                return (
                  <div
                    key={day}
                    onClick={() => onSelectDate(cellDate)}
                    style={{
                      minHeight: 40, borderRadius: 6, padding: '4px 2px', cursor: 'pointer',
                      border: isSelected ? `2px solid ${ACCENT.purple}` : isToday ? `2px solid ${ACCENT.blue}` : '1px solid transparent',
                      background: isSelected ? 'rgba(139, 92, 246, 0.15)' : items.length ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                      display: 'flex', flexDirection: 'column', alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: 'var(--font-size-compact)', fontWeight: isSelected || isToday ? 800 : 500, color: isSelected ? ACCENT.purple : isToday ? ACCENT.blue : 'var(--text-secondary)' }}>{day}</span>
                    <div style={{ display: 'flex', gap: 2, marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                      {items.map((s, i) => (
                        <span
                          key={`${s.id}-${s.poNo}-${i}`}
                          title={isPayment ? `${s.id}: ${s.paymentStatus}` : `${s.id}: ${s.materialStatus}`}
                          style={isPayment
                            ? { width: 10, height: 4, borderRadius: 1, background: PAYMENT_STATUS_COLOR[s.paymentStatus] }
                            : { width: 7, height: 7, borderRadius: '50%', background: s.materialStatus === 'Arrived' ? ACCENT.green : ACCENT.red }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="pc-wrap">
            <style>{PC_CSS}</style>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: '0.6rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button onClick={() => setFyYear(y => y - 1)} aria-label="Previous financial year" style={navStyle}><ChevronLeft size={14} /></button>
                <span style={{ fontSize: 'var(--font-size-body)', fontWeight: 700, color: 'var(--text-primary)', minWidth: 110, textAlign: 'center' }}>
                  FY {fyYear}-{String((fyYear + 1) % 100).padStart(2, '0')}
                </span>
                <button onClick={() => setFyYear(y => y + 1)} aria-label="Next financial year" style={navStyle}><ChevronRight size={14} /></button>
              </div>
              {/* the headings, written once, with the totals for the year */}
              <div style={{ display: 'flex', gap: '0.9rem', flexWrap: 'wrap' }}>
                {KINDS.map(k => (
                  <span key={k} title={MEANING[k]} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 'var(--font-size-compact)', fontWeight: 800, color: KIND_COLOR[k] }}>
                    <span style={{ width: 9, height: 9, borderRadius: '50%', background: KIND_COLOR[k] }} />
                    {WORDS[k]} {fyMonths.reduce((n, m) => n + m[k].length, 0)}
                  </span>
                ))}
              </div>
            </div>

            <div className="pc-grid">
              {fyMonths.map(m => {
                const isNow = m.year === today.getFullYear() && m.month === today.getMonth();
                const goTo = () => { setCalDate(new Date(m.year, m.month, 1)); setView('calendar'); };
                return (
                  <div
                    key={`${m.year}-${m.month}`} role="button" tabIndex={0} className={`pc-cell${isNow ? ' now' : ''}`}
                    title={`Open ${label(m.year, m.month)} in the calendar`}
                    onClick={goTo} onKeyDown={e => { if (e.key === 'Enter') goTo(); }}
                  >
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                      <span style={{ fontSize: 'var(--font-size-body-small)', fontWeight: 800, color: isNow ? ACCENT.blue : 'var(--text-primary)' }}>
                        {new Date(m.year, m.month, 1).toLocaleString('en-US', { month: 'short' })}
                      </span>
                      <span style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)' }}>{m.year}</span>
                    </div>
                    <div className="pc-nums">
                      {KINDS.map(k => {
                        const n = m[k].length;
                        return (
                          <button
                            key={k} type="button" disabled={!n}
                            title={`${WORDS[k]}: ${n}`} aria-label={`${label(m.year, m.month)} ${WORDS[k]}: ${n}`}
                            onClick={e => { e.stopPropagation(); open(k, m); }}
                            className={`pc-num${n ? ' on' : ''}`}
                            style={n ? { background: `${KIND_COLOR[k]}22`, color: KIND_COLOR[k] } : undefined}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem', fontSize: 'var(--font-size-micro)', color: 'var(--text-muted)' }}>
        {view === 'calendar' ? legend.map(([name, color]) => (
          <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
            <span style={{ width: 8, height: isPayment ? 4 : 8, borderRadius: isPayment ? 1 : '50%', background: color, flex: 'none' }} />
            {LEGEND_SHORT[name] ?? name}
          </div>
        )) : (
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
            {isPayment ? 'By payment due date' : 'By ETA date'} · click a month to open it, a number for its list
          </span>
        )}
      </div>
    </div>
  );
}

/* ── Selected Date Details Modal ── */
function DatePaymentDetails({
  selectedDate,
  data,
  paymentData,
  onClose,
}: {
  selectedDate: Date;
  data: Shipment[];
  paymentData: Shipment[];
  onClose: () => void;
}) {
  const matchingShipments = useMemo(() => {
    // payment calendar passes paymentData, ETA calendar passes data
    const dueMatches = paymentData.filter(s => {
      const due = getPaymentDueDate(s);
      return isPaymentCalendarEligible(s) && due ? isSameDay(due, selectedDate) : false;
    });
    const etaMatches = data.filter(s => {
      const eta = toLocalDate(s.eta);
      return eta ? isSameDay(eta, selectedDate) : false;
    });
    return [...dueMatches, ...etaMatches];
  }, [data, paymentData, selectedDate]);

  return (
    <ShipmentListModal
      title={`Shipment & Payment Details for ${formatDMY(selectedDate)}`}
      shipments={matchingShipments}
      onClose={onClose}
      color={ACCENT.purple}
    />
  );
}

/* ── Month-Wise PO Raised vs Payment Status ── */
function MonthlyPoAndPaymentAnalytics({
  data,
  selectedYear,
  onYearChange,
}: {
  data: Shipment[];
  selectedYear: number;
  onYearChange: (y: number) => void;
}) {
  const [clickedMonthIndex, setClickedMonthIndex] = useState<number | null>(null);
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>('ALL');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const materialIdOptions = useMemo(() => {
    const set = new Set<string>();
    data.forEach(s => {
      if (s.materialId?.trim()) set.add(s.materialId.trim());
    });
    return Array.from(set).sort();
  }, [data]);

  const filteredByMaterial = useMemo(() => {
    if (selectedMaterialId === 'ALL') return data;
    return data.filter(s => (s.materialId || 'IC').trim() === selectedMaterialId);
  }, [data, selectedMaterialId]);

  const monthlyData = useMemo(() => {
    const list = MONTH_NAMES.map((m, idx) => ({
      month: m, monthIndex: idx, poRaised: 0, paid: 0, unpaid: 0,
      partial: 0, advance: 0, twoWay: 0, srDate: 0,
    }));

    filteredByMaterial.forEach(s => {
      const poDate = s.poDate ? toLocalDate(s.poDate) : null;
      if (poDate && poDate.getFullYear() === selectedYear) {
        const idx = poDate.getMonth();
        list[idx].poRaised += 1;
        if (s.paymentStatus === 'PAID') list[idx].paid += 1;
        else if (s.paymentStatus === 'NOT PAID') list[idx].unpaid += 1;
        else if (s.paymentStatus === 'PARTIAL') list[idx].partial += 1;
        else if (s.paymentStatus === 'ADVANCE') list[idx].advance += 1;
        else if (s.paymentStatus === '2 WAY') list[idx].twoWay += 1;
        else if (s.paymentStatus === 'SR DATE') list[idx].srDate += 1;
      }
    });

    return list;
  }, [filteredByMaterial, selectedYear]);

  const monthShipments = useMemo(() => {
    if (clickedMonthIndex === null) return [];
    return filteredByMaterial.filter(s => {
      const poDate = s.poDate ? toLocalDate(s.poDate) : null;
      return poDate && poDate.getFullYear() === selectedYear && poDate.getMonth() === clickedMonthIndex;
    });
  }, [filteredByMaterial, selectedYear, clickedMonthIndex]);

  const renderChart = (height: number) => (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        accessibilityLayer={false}
        data={monthlyData}
        barSize={isFullscreen ? 36 : 18}
        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
        style={{ outline: 'none' }}
        onClick={(state: any) => {
          if (state && state.activePayload && state.activePayload.length) {
            setClickedMonthIndex(state.activePayload[0].payload.monthIndex);
          }
        }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="month" tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} />
        <YAxis width={35} allowDecimals={false} tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} />
        <Tooltip content={<ChartTooltip />} />
        <Legend wrapperStyle={{ fontSize: FONT_SIZES.chartLabel, paddingTop: 10 }} />

        <Bar dataKey="poRaised" name="PO Raised" stackId="po" fill={ACCENT.blue} radius={[4, 4, 0, 0]} cursor="pointer" />
        <Bar dataKey="paid" name="Paid" stackId="payments" fill={ACCENT.green} radius={[0, 0, 0, 0]} cursor="pointer" />
        <Bar dataKey="partial" name="Partial" stackId="payments" fill={ACCENT.orange} radius={[0, 0, 0, 0]} cursor="pointer" />
        <Bar dataKey="advance" name="Advance" stackId="payments" fill={ACCENT.blue} radius={[0, 0, 0, 0]} cursor="pointer" />
        <Bar dataKey="twoWay" name="2 Way" stackId="payments" fill={ACCENT.purple} radius={[0, 0, 0, 0]} cursor="pointer" />
        <Bar dataKey="srDate" name="SR Date" stackId="payments" fill={ACCENT.teal} radius={[0, 0, 0, 0]} cursor="pointer" />
        <Bar dataKey="unpaid" name="Unpaid" stackId="payments" fill={ACCENT.red} radius={[4, 4, 0, 0]} cursor="pointer" />
      </BarChart>
    </ResponsiveContainer>
  );

  return (
    <>
      <div
        className="card fade-up delay-1"
        style={{ padding: '1.125rem', minWidth: 0, width: '100%', cursor: 'pointer' }}
        onDoubleClick={() => setIsFullscreen(true)}
        title="Double-click chart to view full screen"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <SectionIcon icon={Filter} color={ACCENT.purple} />
            <div className="section-title" style={{ margin: 0 }}>
              Month-Wise PO & Payment Breakdown ({selectedYear})
            </div>
            <span style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)' }}>(Double-click for Fullscreen)</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <label style={{ fontSize: 'var(--font-size-compact)', fontWeight: 700, color: 'var(--text-muted)' }}>Material ID:</label>
              <select
                value={selectedMaterialId}
                onChange={e => setSelectedMaterialId(e.target.value)}
                style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                  borderRadius: 6, padding: '0.3rem 0.6rem', fontSize: 'var(--font-size-body-small)',
                  color: 'var(--text-primary)', fontWeight: 800, outline: 'none', cursor: 'pointer', maxWidth: 180,
                }}
              >
                <option value="ALL">All Material IDs</option>
                {materialIdOptions.map(matId => (
                  <option key={matId} value={matId}>{matId}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <label style={{ fontSize: 'var(--font-size-compact)', fontWeight: 700, color: 'var(--text-muted)' }}>Enter Year:</label>
              <input
                type="number"
                value={selectedYear}
                onChange={e => onYearChange(Number(e.target.value) || new Date().getFullYear())}
                style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                  borderRadius: 6, padding: '0.3rem 0.6rem', fontSize: 'var(--font-size-body-small)',
                  color: 'var(--text-primary)', fontWeight: 800, outline: 'none', width: 80,
                }}
              />
            </div>
          </div>
        </div>

        {renderChart(260)}
      </div>

      {isFullscreen && (
        <FullscreenChartModal title={`Month-Wise PO & Payment Breakdown (${selectedYear})`} onClose={() => setIsFullscreen(false)}>
          {renderChart(500)}
        </FullscreenChartModal>
      )}

      {clickedMonthIndex !== null && (
        <ShipmentListModal
          title={`Shipments for ${MONTH_NAMES[clickedMonthIndex]} ${selectedYear}${selectedMaterialId !== 'ALL' ? ` (${selectedMaterialId})` : ''}`}
          shipments={monthShipments}
          onClose={() => setClickedMonthIndex(null)}
          color={ACCENT.blue}
        />
      )}
    </>
  );
}

/* ── Supplier-Wise Chart + Interactive Product Pie Chart ── */
function SupplierAndProductAnalytics({ data }: { data: Shipment[] }) {
  const [supplierPage, setSupplierPage] = useState(0);
  const pageSize = 10;
  const [fullscreenChart, setFullscreenChart] = useState<'supplier' | 'product' | null>(null);

  const fullSupplierData = useMemo(() => {
    const map = new Map<string, number>();
    data.forEach(s => {
      map.set(s.supplier, (map.get(s.supplier) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([supplier, count]) => ({ supplier, count }))
      .sort((a, b) => b.count - a.count);
  }, [data]);

  const totalPages = Math.ceil(fullSupplierData.length / pageSize) || 1;

  useEffect(() => {
    if (supplierPage >= totalPages) {
      setSupplierPage(Math.max(0, totalPages - 1));
    }
  }, [totalPages, supplierPage]);

  const supplierData = useMemo(() => {
    const start = supplierPage * pageSize;
    return fullSupplierData.slice(start, start + pageSize);
  }, [fullSupplierData, supplierPage, pageSize]);

  const [selectedSupplier, setSelectedSupplier] = useState<string | null>(null);
  const activeSupplier = selectedSupplier || supplierData[0]?.supplier || fullSupplierData[0]?.supplier || '';

  const productPieData = useMemo(() => {
    if (!activeSupplier) return [];
    const map = new Map<string, number>();
    data.filter(s => s.supplier === activeSupplier).forEach(s => {
      const prod = s.material || 'General Material';
      map.set(prod, (map.get(prod) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value], i) => ({
      name, value, color: PIE_COLORS[i % PIE_COLORS.length],
    }));
  }, [data, activeSupplier]);

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.875rem' }}>
        <div
          className="card fade-up delay-1"
          style={{ padding: '1.125rem', minWidth: 0, cursor: 'pointer' }}
          onDoubleClick={() => setFullscreenChart('supplier')}
          title="Double-click chart to view full screen"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <SectionIcon icon={Users} color={ACCENT.blue} />
                <div className="section-title" style={{ margin: 0 }}>Supplier-Wise Shipments</div>
              </div>
              <span style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>({fullSupplierData.length} total)</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <button
                onClick={(e) => { e.stopPropagation(); setSupplierPage(p => Math.max(0, p - 1)); }}
                disabled={supplierPage === 0}
                style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 6,
                  padding: '0.25rem 0.5rem', cursor: supplierPage === 0 ? 'not-allowed' : 'pointer',
                  opacity: supplierPage === 0 ? 0.4 : 1, display: 'flex', alignItems: 'center', color: 'var(--text-primary)',
                }}
              >
                <ChevronLeft size={16} />
              </button>
              <span style={{ fontSize: 'var(--font-size-compact)', fontWeight: 700, color: 'var(--text-secondary)' }}>
                {supplierPage + 1} / {totalPages}
              </span>
              <button
                onClick={(e) => { e.stopPropagation(); setSupplierPage(p => Math.min(totalPages - 1, p + 1)); }}
                disabled={supplierPage >= totalPages - 1}
                style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 6,
                  padding: '0.25rem 0.5rem', cursor: supplierPage >= totalPages - 1 ? 'not-allowed' : 'pointer',
                  opacity: supplierPage >= totalPages - 1 ? 0.4 : 1, display: 'flex', alignItems: 'center', color: 'var(--text-primary)',
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <ResponsiveContainer width="100%" height={240}>
            <BarChart
              accessibilityLayer={false}
              data={supplierData}
              barSize={28}
              margin={{ top: 10, right: 10, left: 0, bottom: 25 }}
              style={{ outline: 'none' }}
              onClick={(state: any) => {
                if (state && state.activePayload && state.activePayload.length) {
                  setSelectedSupplier(state.activePayload[0].payload.supplier);
                }
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="supplier" tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} interval={0} angle={-20} textAnchor="end" />
              <YAxis width={35} allowDecimals={false} tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="count" name="Shipments" radius={[6, 6, 0, 0]} cursor="pointer">
                {supplierData.map((entry) => (
                  <Cell
                    key={entry.supplier}
                    fill={entry.supplier === activeSupplier ? ACCENT.purple : ACCENT.blue}
                    opacity={entry.supplier === activeSupplier ? 1 : 0.75}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div
          className="card fade-up delay-2"
          style={{ padding: '1.125rem', display: 'flex', flexDirection: 'column', minWidth: 0, cursor: 'pointer' }}
          onDoubleClick={() => setFullscreenChart('product')}
          title="Double-click chart to view full screen"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <SectionIcon icon={PieIcon} color={ACCENT.green} />
              <div className="section-title" style={{ margin: 0 }}>Product Breakdown</div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <label style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)', fontWeight: 600 }}>Supplier:</label>
              <select
                value={activeSupplier}
                onChange={(e) => setSelectedSupplier(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 6,
                  padding: '0.25rem 0.5rem', fontSize: 'var(--font-size-compact)', color: 'var(--text-primary)',
                  fontWeight: 700, outline: 'none', cursor: 'pointer', maxWidth: 160,
                }}
              >
                {fullSupplierData.map(s => (
                  <option key={s.supplier} value={s.supplier}>{s.supplier} ({s.count})</option>
                ))}
              </select>
            </div>
          </div>

          {productPieData.length === 0 ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
              No product data for selected supplier.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart style={{ outline: 'none' }}>
                <Pie
                  data={productPieData}
                  cx="50%" cy="50%"
                  innerRadius={45} outerRadius={75}
                  paddingAngle={4} dataKey="value" stroke="none"
                  label={({ name, percent }: any) => `${name} (${(percent * 100).toFixed(0)}%)`}
                >
                  {productPieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {fullscreenChart === 'supplier' && (
        <FullscreenChartModal title="Supplier-Wise Shipments" onClose={() => setFullscreenChart(null)}>
          <ResponsiveContainer width="100%" height={500}>
            <BarChart accessibilityLayer={false} data={fullSupplierData} barSize={36}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="supplier" tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} interval={0} angle={-25} textAnchor="end" />
              <YAxis allowDecimals={false} tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="count" name="Shipments" fill={ACCENT.blue} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </FullscreenChartModal>
      )}

      {fullscreenChart === 'product' && (
        <FullscreenChartModal title={`Product Breakdown for ${activeSupplier}`} onClose={() => setFullscreenChart(null)}>
          <ResponsiveContainer width="100%" height={500}>
            <PieChart>
              <Pie
                data={productPieData}
                cx="50%" cy="50%"
                innerRadius={80} outerRadius={180}
                paddingAngle={4} dataKey="value" stroke="none"
                label={({ name, value, percent }: any) => `${name}: ${value} (${(percent * 100).toFixed(0)}%)`}
              >
                {productPieData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} stroke="none" />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        </FullscreenChartModal>
      )}
    </>
  );
}

/* ── Material ID-Wise Shipment Count Bar Chart Component ── */
function MaterialIdWiseShipments({ data }: { data: Shipment[] }) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const materialIdData = useMemo(() => {
    const map = new Map<string, number>();
    data.forEach(s => {
      const matId = s.materialId || 'IC';
      map.set(matId, (map.get(matId) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([materialId, count]) => ({ materialId, count }))
      .sort((a, b) => b.count - a.count);
  }, [data]);

  const renderChart = (height: number) => (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart accessibilityLayer={false} data={materialIdData} barSize={isFullscreen ? 36 : 28} margin={{ top: 10, right: 10, left: 0, bottom: 15 }} style={{ outline: 'none' }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="materialId" tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} interval={0} />
        <YAxis width={35} allowDecimals={false} tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} />
        <Tooltip content={<ChartTooltip />} />
        <Bar dataKey="count" name="Shipments" radius={[6, 6, 0, 0]}>
          {materialIdData.map((entry, index) => (
            <Cell key={entry.materialId} fill={PIE_COLORS[index % PIE_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );

  return (
    <>
      <div
        className="card fade-up delay-1"
        style={{ padding: '1.125rem', minWidth: 0, width: '100%', height: '100%', boxSizing: 'border-box', cursor: 'pointer' }}
        onDoubleClick={() => setIsFullscreen(true)}
        title="Double-click chart to view full screen"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <SectionIcon icon={Package} color={ACCENT.teal} />
            <div className="section-title" style={{ margin: 0 }}>Material ID-Wise Shipments</div>
          </div>
          <span style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>({materialIdData.length} Material IDs)</span>
        </div>
        {renderChart(210)}
      </div>

      {isFullscreen && (
        <FullscreenChartModal title="Material ID-Wise Shipments" onClose={() => setIsFullscreen(false)}>
          {renderChart(500)}
        </FullscreenChartModal>
      )}
    </>
  );
}

/* ── Country-Wise Shipments Chart Component ── */
function ShipmentsByCountry({ data }: { data: Shipment[] }) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const countryData = useMemo(() => {
    const map = new Map<string, number>();
    data.forEach(s => {
      const country = s.country || 'Unknown';
      map.set(country, (map.get(country) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count);
  }, [data]);

  const renderChart = (height: number) => (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart accessibilityLayer={false} data={countryData} barSize={isFullscreen ? 36 : 28} margin={{ top: 10, right: 10, left: 0, bottom: 20 }} style={{ outline: 'none' }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="country" tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} interval={0} angle={-15} textAnchor="end" />
        <YAxis width={35} allowDecimals={false} tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} />
        <Tooltip content={<ChartTooltip />} />
        <Bar dataKey="count" name="Shipments" radius={[6, 6, 0, 0]}>
          {countryData.map((entry, index) => (
            <Cell key={entry.country} fill={PIE_COLORS[index % PIE_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );

  return (
    <>
      <div
        className="card fade-up delay-1"
        style={{ padding: '1.125rem', minWidth: 0, width: '100%', height: '100%', boxSizing: 'border-box', cursor: 'pointer' }}
        onDoubleClick={() => setIsFullscreen(true)}
        title="Double-click chart to view full screen"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <SectionIcon icon={Globe} color={ACCENT.purple} />
          <div className="section-title" style={{ margin: 0 }}>Country-Wise Shipments</div>
        </div>
        {renderChart(210)}
      </div>

      {isFullscreen && (
        <FullscreenChartModal title="Country-Wise Shipments" onClose={() => setIsFullscreen(false)}>
          {renderChart(500)}
        </FullscreenChartModal>
      )}
    </>
  );
}

/* ── Shipments by Mode ── */
function ShipmentsByMode({ data }: { data: Shipment[] }) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const modeData = useMemo(() => {
    const counts = new Map<string, number>();
    data.forEach((shipment) => {
      counts.set(shipment.modeOfShipment, (counts.get(shipment.modeOfShipment) ?? 0) + 1);
    });
    return Array.from(counts, ([mode, count], index) => ({
      mode, count, color: [ACCENT.blue, ACCENT.teal, ACCENT.purple][index % 3],
    }));
  }, [data]);

  const modeIcon = (mode: string, color: string) =>
    mode === 'Sea' ? <Anchor size={14} color={color} />
      : mode === 'Air' ? <Plane size={14} color={color} />
        : <Package size={14} color={color} />;

  const renderChart = (height: number) => (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart accessibilityLayer={false} data={modeData} barSize={isFullscreen ? 50 : 36} barCategoryGap="40%" margin={{ top: 10, right: 10, left: 0, bottom: 0 }} style={{ outline: 'none' }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="mode" tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} />
        <YAxis width={35} allowDecimals={false} tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} />
        <Tooltip content={<ChartTooltip />} />
        <Bar dataKey="count" name="Shipments" radius={[6, 6, 0, 0]}>
          {modeData.map((entry, i) => (
            <Cell key={i} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );

  return (
    <>
      <div
        className="card fade-up delay-1"
        style={{ padding: '1.125rem', minWidth: 0, width: '100%', height: '100%', boxSizing: 'border-box', cursor: 'pointer' }}
        onDoubleClick={() => setIsFullscreen(true)}
        title="Double-click chart to view full screen"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <SectionIcon icon={Truck} color={ACCENT.orange} />
          <div className="section-title" style={{ margin: 0 }}>Shipments by Mode</div>
        </div>
        {renderChart(210)}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '1.5rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
          {modeData.map(m => (
            <div key={m.mode} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {modeIcon(m.mode, m.color)}
              <span style={{ fontSize: 'var(--font-size-body-small)', fontWeight: 700, color: 'var(--text-primary)' }}>{m.count}</span>
              <span style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>{m.mode}</span>
            </div>
          ))}
        </div>
      </div>

      {isFullscreen && (
        <FullscreenChartModal title="Shipments by Mode" onClose={() => setIsFullscreen(false)}>
          {renderChart(500)}
        </FullscreenChartModal>
      )}
    </>
  );
}

/* ── CHA Clearance Chart ── */
function ChaCustomsClearanceChart({
  data,
  onSelectCha,
}: {
  data: Shipment[];
  onSelectCha: (chaName: string, items: Shipment[]) => void;
}) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const chaData = useMemo(() => {
    const pendingClearanceShipments = data.filter(s => s.materialStatus === 'At Port');

    const map = new Map<string, Shipment[]>();
    pendingClearanceShipments.forEach(s => {
      const chaName = s.cha?.trim() || 'Unassigned / Direct';
      const existing = map.get(chaName) || [];
      existing.push(s);
      map.set(chaName, existing);
    });

    return Array.from(map.entries())
      .map(([cha, items]) => ({ cha, count: items.length, items }))
      .sort((a, b) => b.count - a.count);
  }, [data]);

  const totalPending = chaData.reduce((acc, curr) => acc + curr.count, 0);

  const renderChart = (height: number | `${number}%`) => (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        accessibilityLayer={false}
        data={chaData}
        barSize={isFullscreen ? 36 : 20}
        margin={{ top: 5, right: 5, left: -15, bottom: 15 }}
        style={{ outline: 'none' }}
        onClick={(state: any) => {
          if (state && state.activePayload && state.activePayload.length) {
            const payload = state.activePayload[0].payload;
            onSelectCha(payload.cha, payload.items);
          }
        }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="cha" tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} interval={0} angle={-15} textAnchor="end" />
        <YAxis width={30} allowDecimals={false} tick={{ fontSize: FONT_SIZES.chartLabel, fill: 'var(--text-muted)' }} />
        <Tooltip content={<ChartTooltip />} />
        <Bar dataKey="count" name="Pending Clearance" fill={ACCENT.purple} radius={[4, 4, 0, 0]} cursor="pointer">
          {chaData.map((entry, index) => (
            <Cell key={entry.cha} fill={PIE_COLORS[index % PIE_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );

  return (
    <>
      <div
        style={{
          display: 'flex', flexDirection: 'column', flex: 1, minHeight: 120,
          justifyContent: 'space-between', paddingTop: '0.5rem',
          borderTop: '1px dashed var(--border)', boxSizing: 'border-box',
          overflow: 'hidden', cursor: 'pointer',
        }}
        onDoubleClick={() => setIsFullscreen(true)}
        title="Double-click chart to view full screen"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <SectionIcon icon={Anchor} color={ACCENT.purple} />
            <div className="section-title" style={{ margin: 0, fontSize: 'var(--font-size-compact)', fontWeight: 700 }}>
              CHA-Wise Customs Clearance Pending (At Port)
            </div>
          </div>
          <span style={{ fontSize: 'var(--font-size-compact)', color: ACCENT.purple, fontWeight: 700 }}>
            {totalPending} Pending
          </span>
        </div>

        {chaData.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-compact)' }}>
            No shipments currently at port awaiting clearance.
          </div>
        ) : (
          renderChart('100%')
        )}
      </div>

      {isFullscreen && (
        <FullscreenChartModal title="CHA-Wise Customs Clearance Pending (At Port)" onClose={() => setIsFullscreen(false)}>
          {renderChart(500)}
        </FullscreenChartModal>
      )}
    </>
  );
}

/* ── Material Status Breakdown Container ── */
function MaterialStatusBreakdown({
  data,
  onSelectStatus,
  onSelectCha,
}: {
  data: Shipment[];
  onSelectStatus: (status: MaterialStatus, shipments: Shipment[]) => void;
  onSelectCha: (chaName: string, items: Shipment[]) => void;
}) {
  const statusCounts = useMemo(() => {
    const map: Record<string, number> = {};
    data.forEach(s => { map[s.materialStatus] = (map[s.materialStatus] || 0) + 1; });
    const statuses: MaterialStatus[] = ['Pending Shipment', 'In Transit', 'At Port', 'Customs Clearance', 'Arrived'];
    return statuses.map(st => ({
      status: st, count: map[st] || 0, color: MATERIAL_STATUS_COLOR[st],
      shipments: data.filter(s => s.materialStatus === st),
    }));
  }, [data]);

  const totalShipmentsCount = Math.max(data.length, 1);

  return (
    <div className="card fade-up delay-2" style={{
      padding: '1rem', minWidth: 0, width: '100%', height: '100%',
      display: 'flex', flexDirection: 'column',
      boxSizing: 'border-box', overflow: 'hidden',
    }}>
      <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <SectionIcon icon={Layers} color={ACCENT.purple} />
            <div className="section-title" style={{ margin: 0 }}>Material Status</div>
          </div>
          <span style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>Tap status to inspect</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          {statusCounts.map(s => {
            const pct = ((s.count / totalShipmentsCount) * 100).toFixed(1);
            return (
              <div
                key={s.status}
                onClick={() => onSelectStatus(s.status, s.shipments)}
                style={{ cursor: 'pointer', borderRadius: 4, padding: '2px 4px', transition: 'background 0.15s' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-secondary)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                  <span style={{
                    display: 'inline-block', padding: '1px 6px', borderRadius: 8,
                    background: `${s.color}18`, color: s.color, fontSize: 'var(--font-size-tiny)', fontWeight: 700,
                  }}>
                    {s.status}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ fontSize: 'var(--font-size-compact)', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {s.count} <span style={{ fontSize: 'var(--font-size-tiny)', fontWeight: 600, color: 'var(--text-muted)' }}>({pct}%)</span>
                    </span>
                    <span style={{ fontSize: 'var(--font-size-tiny)', color: ACCENT.blue }}>→</span>
                  </div>
                </div>
                <div style={{ height: 4, borderRadius: 2, background: 'var(--bg-secondary)', overflow: 'hidden' }}>
                  <div style={{
                    height: '100%', borderRadius: 2, width: `${(s.count / totalShipmentsCount) * 100}%`,
                    background: s.color, transition: 'width 0.6s ease',
                  }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ChaCustomsClearanceChart data={data} onSelectCha={onSelectCha} />
    </div>
  );
}

/* ── Upcoming & Overdue Payments Table: Exports ONLY filtered due payment items ── */
function DuePaymentsTable({ data }: { data: Shipment[] }) {
  const [currentPage, setCurrentPage] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [colFilters, setColFilters] = useState({
    shipmentId: '', supplier: '', country: '', poDate: '', invoiceDate: '',
    blDate: '', paymentTerms: '', dueDate: '', paymentStatus: '', materialStatus: '',
  });

  const pageSize = 10;

  const handleFilterChange = (col: keyof typeof colFilters, val: string) => {
    setColFilters(prev => ({ ...prev, [col]: val.toLowerCase() }));
  };

  const allRows = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();

    return data
      .map(s => ({
        shipment: s, dueDate: getPaymentDueDate(s), daysLeft: getDaysUntilDue(s), period: getPaymentPeriod(s),
      }))
      .filter(r => r.dueDate !== null && isPaymentCalendarEligible(r.shipment))
      .filter(r => {
        const s = r.shipment;
        const shipmentIdStr = s.id.toLowerCase();
        const supplierStr = (s.supplier || '').toLowerCase();
        const countryStr = (s.country || '').toLowerCase();
        const poDateStr = `${s.poNo} ${s.poDate ? formatDMY(s.poDate) : ''}`.toLowerCase();
        const invoiceDateStr = `${s.invoiceNo} ${s.invoiceDate ? formatDMY(s.invoiceDate) : ''}`.toLowerCase();
        const blDateStr = `${s.blNo || ''} ${s.blDate ? formatDMY(s.blDate) : ''}`.toLowerCase();
        const paymentTermsStr = getPaymentTermsLabel(s).toLowerCase();
        const dueDateStr = r.dueDate ? formatDMY(r.dueDate).toLowerCase() : '';
        const paymentStatusStr = s.paymentStatus.toLowerCase();
        const materialStatusStr = s.materialStatus.toLowerCase();

        const matchesGlobal = !q || (
          shipmentIdStr.includes(q) || supplierStr.includes(q) || countryStr.includes(q) ||
          poDateStr.includes(q) || invoiceDateStr.includes(q) || blDateStr.includes(q) ||
          paymentTermsStr.includes(q) || dueDateStr.includes(q) || paymentStatusStr.includes(q) ||
          materialStatusStr.includes(q)
        );

        const matchesCol =
          shipmentIdStr.includes(colFilters.shipmentId) &&
          supplierStr.includes(colFilters.supplier) &&
          countryStr.includes(colFilters.country) &&
          poDateStr.includes(colFilters.poDate) &&
          invoiceDateStr.includes(colFilters.invoiceDate) &&
          blDateStr.includes(colFilters.blDate) &&
          paymentTermsStr.includes(colFilters.paymentTerms) &&
          dueDateStr.includes(colFilters.dueDate) &&
          paymentStatusStr.includes(colFilters.paymentStatus) &&
          materialStatusStr.includes(colFilters.materialStatus);

        return matchesGlobal && matchesCol;
      })
      .sort((a, b) => {
        if (a.daysLeft === null) return 1;
        if (b.daysLeft === null) return -1;
        return a.daysLeft - b.daysLeft;
      });
  }, [data, searchTerm, colFilters]);

  const totalPages = Math.ceil(allRows.length / pageSize) || 1;

  useEffect(() => {
    if (currentPage >= totalPages) {
      setCurrentPage(Math.max(0, totalPages - 1));
    }
  }, [totalPages, currentPage]);

  const rows = useMemo(() => {
    const start = currentPage * pageSize;
    return allRows.slice(start, start + pageSize);
  }, [allRows, currentPage, pageSize]);

  const cell: React.CSSProperties = { padding: '0.55rem 0.875rem' };

  const inputFilterStyle: React.CSSProperties = {
    width: '100%', padding: '0.25rem 0.4rem', marginTop: '0.35rem',
    fontSize: 'var(--font-size-compact)', background: 'var(--bg-card)',
    border: '1px solid var(--border)', borderRadius: 4, color: 'var(--text-primary)',
    outline: 'none', boxSizing: 'border-box', fontWeight: 400, textTransform: 'none',
  };

  return (
    <div className="card fade-up delay-1" style={{ padding: '1.125rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <SectionIcon icon={Clock} color={ACCENT.orange} />
            <div className="section-title" style={{ margin: 0 }}>Upcoming Due Payments</div>
          </div>
          <span style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>({allRows.length} total)</span>

          <div style={{
            display: 'flex', alignItems: 'center', gap: '0.4rem',
            background: 'var(--bg-secondary)', border: '1px solid var(--border)',
            borderRadius: 6, padding: '0.2rem 0.5rem', minWidth: 220,
          }}>
            <Search size={14} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Search due payments..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              style={{
                border: 'none', outline: 'none', background: 'transparent',
                fontSize: 'var(--font-size-compact)', color: 'var(--text-primary)', width: '100%',
              }}
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0 }}>
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {/* EXPORTS ONLY THE FILTERED DUE PAYMENTS */}
          <button
            onClick={() => exportToExcelWithGreenHeader(allRows.map(r => r.shipment), 'Upcoming_Due_Payments')}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: '#198754', color: '#fff', border: 'none',
              borderRadius: 6, padding: '0.35rem 0.75rem', cursor: 'pointer',
              fontSize: 'var(--font-size-compact)', fontWeight: 700,
              boxShadow: `0 2px 6px rgba(25, 135, 84, 0.4)`,
            }}
            title="Export current due payment search view to Excel"
          >
            <Download size={14} />
            Export Excel
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <button
              onClick={() => setCurrentPage(p => Math.max(0, p - 1))}
              disabled={currentPage === 0}
              style={{
                background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 6,
                padding: '0.25rem 0.5rem', cursor: currentPage === 0 ? 'not-allowed' : 'pointer',
                opacity: currentPage === 0 ? 0.4 : 1, display: 'flex', alignItems: 'center', color: 'var(--text-primary)',
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <span style={{ fontSize: 'var(--font-size-compact)', fontWeight: 700, color: 'var(--text-secondary)' }}>
              {currentPage + 1} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages - 1, p + 1))}
              disabled={currentPage >= totalPages - 1}
              style={{
                background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 6,
                padding: '0.25rem 0.5rem', cursor: currentPage >= totalPages - 1 ? 'not-allowed' : 'pointer',
                opacity: currentPage >= totalPages - 1 ? 0.4 : 1, display: 'flex', alignItems: 'center', color: 'var(--text-primary)',
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--font-size-body)' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg-secondary)' }}>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                Shipment ID
                <input type="text" placeholder="Filter..." value={colFilters.shipmentId} onChange={e => handleFilterChange('shipmentId', e.target.value)} style={inputFilterStyle} />
              </th>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                Supplier
                <input type="text" placeholder="Filter..." value={colFilters.supplier} onChange={e => handleFilterChange('supplier', e.target.value)} style={inputFilterStyle} />
              </th>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                Country
                <input type="text" placeholder="Filter..." value={colFilters.country} onChange={e => handleFilterChange('country', e.target.value)} style={inputFilterStyle} />
              </th>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                PO & Date
                <input type="text" placeholder="Filter..." value={colFilters.poDate} onChange={e => handleFilterChange('poDate', e.target.value)} style={inputFilterStyle} />
              </th>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                Invoice & Date
                <input type="text" placeholder="Filter..." value={colFilters.invoiceDate} onChange={e => handleFilterChange('invoiceDate', e.target.value)} style={inputFilterStyle} />
              </th>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                BL & Date
                <input type="text" placeholder="Filter..." value={colFilters.blDate} onChange={e => handleFilterChange('blDate', e.target.value)} style={inputFilterStyle} />
              </th>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                Payment Terms
                <input type="text" placeholder="Filter..." value={colFilters.paymentTerms} onChange={e => handleFilterChange('paymentTerms', e.target.value)} style={inputFilterStyle} />
              </th>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                Due Date
                <input type="text" placeholder="Filter..." value={colFilters.dueDate} onChange={e => handleFilterChange('dueDate', e.target.value)} style={inputFilterStyle} />
              </th>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                PRW Status
                <input type="text" placeholder="Filter..." value={colFilters.paymentStatus} onChange={e => handleFilterChange('paymentStatus', e.target.value)} style={inputFilterStyle} />
              </th>
              <th style={{ ...cell, textAlign: 'left', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                Material Status
                <input type="text" placeholder="Filter..." value={colFilters.materialStatus} onChange={e => handleFilterChange('materialStatus', e.target.value)} style={inputFilterStyle} />
              </th>
              <th style={{ ...cell, textAlign: 'center', fontWeight: 700, fontSize: 'var(--font-size-small)', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>More</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={11} style={{ ...cell, textAlign: 'center', color: 'var(--text-muted)', padding: '1.5rem' }}>
                  No payments found matching search criteria.
                </td>
              </tr>
            )}
            {rows.map((r, i) => {
              const s = r.shipment;
              const daysLeft = r.daysLeft ?? 0;
              const overdue = daysLeft < 0;
              const urgent = daysLeft >= 0 && daysLeft <= 7;

              const daysColor = overdue ? ACCENT.red : urgent ? ACCENT.orange : ACCENT.green;
              const statusColor = PAYMENT_STATUS_COLOR[s.paymentStatus];

              return (
                <tr key={`${s.id}-${s.poNo}-${i}`} style={{ borderBottom: '1px solid var(--border)', background: i % 2 === 1 ? 'var(--bg-secondary)' : 'transparent' }}>
                  <td style={{ ...cell, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', fontSize: 'var(--font-size-body-small)' }}>{s.id}</td>
                  <td style={{ ...cell, fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', fontSize: 'var(--font-size-body-small)' }}>{s.supplier}</td>
                  <td style={{ ...cell, color: 'var(--text-secondary)', fontSize: 'var(--font-size-body-small)' }}>{s.country || '—'}</td>
                  <td style={{ ...cell, color: 'var(--text-secondary)', fontSize: 'var(--font-size-body-small)' }}>
                    <div>{s.poNo}</div>
                    <div style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>{s.poDate ? formatDMY(s.poDate) : '—'}</div>
                  </td>
                  <td style={{ ...cell, color: 'var(--text-secondary)', fontSize: 'var(--font-size-body-small)' }}>
                    <div>{s.invoiceNo}</div>
                    <div style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>{s.invoiceDate ? formatDMY(s.invoiceDate) : '—'}</div>
                  </td>
                  <td style={{ ...cell, color: 'var(--text-secondary)', fontSize: 'var(--font-size-body-small)' }}>
                    <div>{s.blNo || '—'}</div>
                    <div style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>{s.blDate ? formatDMY(s.blDate) : '—'}</div>
                  </td>
                  <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                    <div style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: 'var(--font-size-body-small)' }}>{getPaymentTermsLabel(s)}</div>
                  </td>
                  <td style={{ ...cell, color: 'var(--text-secondary)', fontSize: 'var(--font-size-body-small)', whiteSpace: 'nowrap' }}>
                    <div>{r.dueDate ? formatDMY(r.dueDate) : '—'}</div>
                    <span style={{
                      display: 'inline-block', marginTop: 2, padding: '2px 8px', borderRadius: 8,
                      background: `${daysColor}18`, color: daysColor, fontSize: 'var(--font-size-compact)', fontWeight: 700,
                    }}>
                      {overdue ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`}
                    </span>
                  </td>
                  <td style={cell}>
                    <span style={{
                      display: 'inline-block', padding: '2px 8px', borderRadius: 8,
                      background: `${statusColor}18`, color: statusColor, fontSize: 'var(--font-size-compact)', fontWeight: 700, whiteSpace: 'nowrap',
                    }}>
                      {s.paymentStatus}
                    </span>
                  </td>
                  <td style={cell}>
                    <span style={{
                      display: 'inline-block', padding: '3px 8px', borderRadius: 8,
                      background: `${MATERIAL_STATUS_COLOR[s.materialStatus]}18`, color: MATERIAL_STATUS_COLOR[s.materialStatus],
                      fontWeight: 800, fontSize: 'var(--font-size-tiny)',
                    }}>
                      {s.materialStatus}
                    </span>
                  </td>
                  <td style={{ ...cell, textAlign: 'center' }}>
                    <ActionMenu shipment={s} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Main Dashboard Page
═══════════════════════════════════════════════════════════════════════════ */
export default function ShipmentDashboardPage() {
  const { shipments, poPayments, ready, error } = useShipments();
  const { setNotifications } = useNotifications();
  const [searchTerm, setSearchTerm] = useState('');
  const [showShipmentsWithoutPoDate, setShowShipmentsWithoutPoDate] = useState(false);
  const [dashboardPoDateRange, setDashboardPoDateRange] = useState(() => getDefaultPoDateRange('year'));
  const financialYear = useMemo(() => getFinancialYearRange(), []);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<{ date: Date; mode: 'payment' | 'eta' } | null>(null);

  const [activeModal, setActiveModal] = useState<{ title: string; color: string; data: Shipment[]; unitLabel?: string } | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());

  const filterList = useCallback((list: Shipment[]) => {
    const q = searchTerm.toLowerCase();
    return list.filter(s => {
      const matchesPoDate = hasPoDate(s.poDate)
        ? poDateMatchesRange(s.poDate, dashboardPoDateRange.startDate, dashboardPoDateRange.endDate)
        : showShipmentsWithoutPoDate;
      return matchesPoDate &&
        (!searchTerm.trim() ||
          s.supplier.toLowerCase().includes(q) ||
          s.invoiceNo.toLowerCase().includes(q) ||
          s.material.toLowerCase().includes(q) ||
          (s.materialId ?? '').toLowerCase().includes(q) ||
          s.blNo.toLowerCase().includes(q) ||
          s.poNo.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          s.country.toLowerCase().includes(q) ||
          s.modeOfShipment.toLowerCase().includes(q) ||
          (s.otherModeDetail ?? '').toLowerCase().includes(q));
    });
  }, [searchTerm, dashboardPoDateRange, showShipmentsWithoutPoDate]);

  const filtered = useMemo(() => filterList(shipments), [filterList, shipments]);
  const filteredPoPayments = useMemo(() => filterList(poPayments), [filterList, poPayments]);

  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const kpis = useMemo(() => {
    const totalList = filtered;
    const inTransitList = filtered.filter(s => s.materialStatus === 'In Transit');
    const pendingPaymentsList = filteredPoPayments.filter(s => s.paymentStatus === 'NOT PAID');
    const overduePaymentsList = filteredPoPayments.filter(s => isPaymentOverdue(s));

    const etdSurpassedNotTransitList = filtered.filter(s => {
      if (s.materialStatus !== 'Pending Shipment') return false;
      const etd = s.etd ? toLocalDate(s.etd) : null;
      return etd ? etd < today : false;
    });

    const etaSurpassedNotArrivedList = filtered.filter(s => {
      if (s.materialStatus === 'Arrived') return false;
      const eta = s.eta ? toLocalDate(s.eta) : null;
      return eta ? eta < today : false;
    });

    return {
      total: totalList,
      inTransit: inTransitList,
      pendingPayments: pendingPaymentsList,
      overduePayments: overduePaymentsList,
      etdSurpassedNotTransit: etdSurpassedNotTransitList,
      etaSurpassedNotArrived: etaSurpassedNotArrivedList,
    };
  }, [filtered, filteredPoPayments, today]);

  useEffect(() => {
    setNotifications(kpis.overduePayments as any, kpis.etaSurpassedNotArrived as any);
  }, [kpis.overduePayments, kpis.etaSurpassedNotArrived, setNotifications]);

  if (!ready) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-body)' }}>
        Loading shipments…
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" style={{ padding: '0.75rem 1rem', borderRadius: 8, color: 'var(--accent-red)', background: 'rgba(239,68,68,0.12)' }}>
        Shipment data could not be loaded: {error}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
          <h2 style={{ fontSize: 'var(--font-size-section-heading)', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            Shipment Dashboard
          </h2>

          <div style={{
            display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap',
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius: 8, padding: '0.25rem 0.6rem', boxShadow: 'var(--card-shadow)',
          }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--text-secondary)', fontSize: 'var(--font-size-compact)', fontWeight: 700 }}>
              From:
              <input
                type="date"
                aria-label="Dashboard PO date from"
                value={dashboardPoDateRange.startDate}
                max={dashboardPoDateRange.endDate || undefined}
                onChange={(event) => setDashboardPoDateRange((range) => ({ ...range, startDate: event.target.value }))}
                style={{ height: 28, padding: '0.15rem 0.4rem', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', font: 'inherit', fontSize: 'var(--font-size-compact)' }}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--text-secondary)', fontSize: 'var(--font-size-compact)', fontWeight: 700 }}>
              To:
              <input
                type="date"
                aria-label="Dashboard PO date to"
                value={dashboardPoDateRange.endDate}
                min={dashboardPoDateRange.startDate || undefined}
                onChange={(event) => setDashboardPoDateRange((range) => ({ ...range, endDate: event.target.value }))}
                style={{ height: 28, padding: '0.15rem 0.4rem', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', font: 'inherit', fontSize: 'var(--font-size-compact)' }}
              />
            </label>
            <button
              type="button"
              onClick={() => setDashboardPoDateRange({ startDate: '', endDate: '' })}
              style={{ height: 28, padding: '0.15rem 0.5rem', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', font: 'inherit', fontSize: 'var(--font-size-compact)', fontWeight: 700, cursor: 'pointer' }}
            >
              All dates
            </button>
            <button
              type="button"
              onClick={() => setDashboardPoDateRange(getDefaultPoDateRange('year'))}
              style={{ height: 28, padding: '0.15rem 0.5rem', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-secondary)', color: 'var(--text-primary)', font: 'inherit', fontSize: 'var(--font-size-compact)', fontWeight: 700, cursor: 'pointer' }}
            >
              This financial year
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          {/* MAIN PAGE EXCEL EXPORT BUTTON (EXPORTS ALL CURRENTLY FILTERED DASHBOARD DATA) */}
          <button
            onClick={() => exportToExcelWithGreenHeader(filtered, 'Dashboard_Shipments')}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '0.5rem 1rem', borderRadius: 8,
              background: '#198754', color: '#fff',
              border: 'none', cursor: 'pointer',
              fontSize: 'var(--font-size-body-small)', fontWeight: 700,
              fontFamily: 'inherit',
              boxShadow: `0 2px 8px rgba(25, 135, 84, 0.4)`,
            }}
          >
            <Download size={15} />
            Export Excel
          </button>

          <Link href="/shipment-register/history" style={{ textDecoration: 'none' }}>
            <button style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '0.5rem 1rem', borderRadius: 8,
              background: 'var(--bg-card)', color: 'var(--text-primary)',
              border: '1px solid var(--border)', cursor: 'pointer',
              fontSize: 'var(--font-size-body-small)', fontWeight: 700,
              fontFamily: 'inherit', boxShadow: 'var(--card-shadow)',
              transition: 'transform 0.15s',
            }}>
              History
            </button>
          </Link>
          <Link href="/shipment-register/entry" style={{ textDecoration: 'none' }}>
            <button style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '0.5rem 1rem', borderRadius: 8,
              background: ACCENT.blue, color: '#fff',
              border: 'none', cursor: 'pointer',
              fontSize: 'var(--font-size-body-small)', fontWeight: 700,
              fontFamily: 'inherit', boxShadow: `0 2px 8px ${ACCENT.blue}40`,
              transition: 'transform 0.15s, box-shadow 0.15s',
            }}>
              <Plus size={15} />
              New Entry
            </button>
          </Link>
        </div>
      </div>

      {/* Search Bar */}
      <div className="fade-up" style={{
        display: 'flex', alignItems: 'center', gap: '0.625rem',
        background: 'var(--bg-card)', border: '1px solid var(--border)',
        borderRadius: 10, padding: '0.45rem 0.875rem',
        boxShadow: 'var(--card-shadow)', marginBottom: '0.25rem',
      }}>
        <Search size={15} color="var(--text-muted)" />
        <input
          type="text"
          placeholder="Search by supplier, invoice, material, BL, PO, country…"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          style={{
            flex: 1, border: 'none', outline: 'none',
            background: 'transparent', fontSize: 'var(--font-size-body-small)',
            color: 'var(--text-primary)', fontFamily: 'inherit',
          }}
        />
        {searchTerm && (
          <button onClick={() => setSearchTerm('')} style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--border)',
            borderRadius: 6, padding: '0.2rem 0.5rem', cursor: 'pointer',
            fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)',
            fontFamily: 'inherit',
          }}>
            Clear
          </button>
        )}
        <span style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
          {filtered.length} shipment{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* KPI Stat Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.5rem' }}>
        <KpiCard
          icon={Package} label="Total Shipments" value={kpis.total.length} total={kpis.total.length}
          color={ACCENT.blue} delay={0.05}
          onClick={() => setActiveModal({ title: 'Total Shipments', color: ACCENT.blue, data: kpis.total })}
        />
        <KpiCard
          icon={Ship} label="In Transit" value={kpis.inTransit.length} total={kpis.total.length}
          color={ACCENT.orange} delay={0.1}
          onClick={() => setActiveModal({ title: 'In Transit Shipments', color: ACCENT.orange, data: kpis.inTransit })}
        />
        <KpiCard
          icon={AlertCircle} label="Pending + Overdue" value={kpis.pendingPayments.length} total={filteredPoPayments.length}
          color={ACCENT.red} delay={0.15}
          onClick={() => setActiveModal({ title: 'Pending Payments', color: ACCENT.red, data: kpis.pendingPayments, unitLabel: 'PO' })}
        />
        <KpiCard
          icon={Clock} label="Overdue Payments" value={kpis.overduePayments.length} total={filteredPoPayments.length}
          color={ACCENT.red} delay={0.2} pulsing={kpis.overduePayments.length > 0}
          onClick={() => setActiveModal({ title: 'Overdue Payments', color: ACCENT.red, data: kpis.overduePayments, unitLabel: 'PO' })}
        />
        <KpiCard
          icon={PackageX} label="Missed ETD" value={kpis.etdSurpassedNotTransit.length} total={kpis.total.length}
          color={ACCENT.red} delay={0.25} pulsing={kpis.etdSurpassedNotTransit.length > 0}
          onClick={() => setActiveModal({ title: 'ETD Surpassed – Still Pending Shipment', color: ACCENT.red, data: kpis.etdSurpassedNotTransit })}
        />
        <KpiCard
          icon={Anchor} label="Missed ETA" value={kpis.etaSurpassedNotArrived.length} total={kpis.total.length}
          color={ACCENT.orange} delay={0.3} pulsing={kpis.etaSurpassedNotArrived.length > 0}
          onClick={() => setActiveModal({ title: 'ETA Passed – Not Arrived', color: ACCENT.orange, data: kpis.etaSurpassedNotArrived })}
        />
      </div>

      {activeModal && (
        <ShipmentListModal
          title={activeModal.title}
          shipments={activeModal.data}
          color={activeModal.color}
          unitLabel={activeModal.unitLabel}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Analytics Rows */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.5rem', alignItems: 'stretch' }}>
        <PaymentCalendar
          mode="payment"
          data={filteredPoPayments}
          selectedDate={selectedCalendarDate?.mode === 'payment' ? selectedCalendarDate.date : null}
          onSelectDate={(date) => setSelectedCalendarDate({ date, mode: 'payment' })}
          onOpenList={(title, items, color, unitLabel) => setActiveModal({ title, color, data: items, unitLabel })}
        />
        <PaymentCalendar
          mode="eta"
          data={filtered}
          selectedDate={selectedCalendarDate?.mode === 'eta' ? selectedCalendarDate.date : null}
          onSelectDate={(date) => setSelectedCalendarDate({ date, mode: 'eta' })}
          onOpenList={(title, items, color, unitLabel) => setActiveModal({ title, color, data: items, unitLabel })}
        />
        <MaterialStatusBreakdown
          data={filtered}
          onSelectStatus={(status, items) => {
            setActiveModal({
              title: `Shipments in ${status}`,
              color: MATERIAL_STATUS_COLOR[status],
              data: items,
            });
          }}
          onSelectCha={(chaName, items) => {
            setActiveModal({
              title: `Customs Clearance Pending (At Port) for CHA: ${chaName}`,
              color: ACCENT.purple,
              data: items,
            });
          }}
        />
      </div>

      {selectedCalendarDate && (
        <DatePaymentDetails
          selectedDate={selectedCalendarDate.date}
          data={selectedCalendarDate.mode === 'eta' ? filtered : []}
          paymentData={selectedCalendarDate.mode === 'payment' ? filteredPoPayments : []}
          onClose={() => setSelectedCalendarDate(null)}
        />
      )}

      <MonthlyPoAndPaymentAnalytics
        data={filteredPoPayments}
        selectedYear={selectedYear}
        onYearChange={setSelectedYear}
      />

      <SupplierAndProductAnalytics data={filtered} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.5rem' }}>
        <ShipmentsByMode data={filtered} />
        <MaterialIdWiseShipments data={filtered} />
        <ShipmentsByCountry data={filtered} />
      </div>

      <DuePaymentsTable data={filteredPoPayments} />
    </div>
  );
}