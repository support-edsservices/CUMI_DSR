// File: frontend/app/shipment-register/ShipmentWizard.tsx
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BadgePercent,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Coins,
  Container,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Landmark,
  PackageCheck,
  Paperclip,
  Plus,
  Receipt,
  Save,
  ShieldCheck,
  Ship,
  Ticket,
  Trash2,
  Truck,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import type { MasterEntry, MasterType } from '@/data/masterData';
import Tracker from './Tracker';
import { computeDueDate, ruleFromMaster } from './paymentDue';
import { TABLES, type Field, type FormData, type Row, type Table } from './schema';

const API = `${BASE_URL}/api/register`;
const CHILD_TABLES = new Set(TABLES.map((x) => x.name).filter((n) => n !== 'Shipment' && n !== 'PurchaseOrder'));

const FIELD_MASTER_MAP: Partial<Record<string, MasterType>> = {
  Div: 'divisions',
  Material: 'materials',
  VendorName: 'vendors',
  CountryOfOrigin: 'countries',
  POCurrency: 'currencies',
  ProformaInvoiceCurrency: 'currencies',
  CommercialInvoiceCurrency: 'currencies',
  BOACurrency: 'currencies',
  BOECurrency: 'currencies',
  PaymentTerms: 'payment-terms',
  Port: 'ports',
  PortOfDispatch: 'ports',
  PortOfDelivery: 'ports',
  ScripPort: 'ports',
  FreightForwarderName: 'freight-forwarders',
  VesselFlightName: 'vessels',
  CHAAgentName: 'cha-agents',
};

const CODE_FIELD_FOR_MASTER: Partial<Record<string, string>> = {
  VendorName: 'VendorCode',
  CHAAgentName: 'CHAAgentVendorCode',
};

// Short label shown under each step dot in the tracker
const SHORT_NAME: Record<string, string> = {
  Shipment: 'Shipment', PurchaseOrder: 'PO', ProformaInvoice: 'PI', CommercialInvoice: 'CI',
  BillOfEntry: 'BOE', Transport: 'Transport', PaymentBank: 'Payment', BankDetails: 'Bank',
  GRNDocuments: 'GRN', LetterOfCredit: 'LC', Freight: 'Freight', EPCG: 'EPCG',
  ScripDetails: 'Scrip', CHAAgent: 'CHA',
};

// Distinct vibrant colors, icons & descriptions for every step
const STEP_META: Record<string, { icon: React.ReactNode; desc: string; tone: string; tone2: string }> = {
  Shipment: {
    icon: <Ship size={20} />,
    desc: 'General cargo details, division',
    tone: '#2563eb',
    tone2: '#38bdf8',
  },
  PurchaseOrder: {
    icon: <FileText size={20} />,
    desc: 'PO items, values, exchange rate',
    tone: '#6366f1',
    tone2: '#a855f7',
  },
  ProformaInvoice: {
    icon: <FileSpreadsheet size={20} />,
    desc: 'PI currency, advance payment details',
    tone: '#0891b2',
    tone2: '#2dd4bf',
  },
  CommercialInvoice: {
    icon: <Receipt size={20} />,
    desc: 'Commercial invoice & supplier billing',
    tone: '#0d9488',
    tone2: '#34d399',
  },
  BillOfEntry: {
    icon: <ShieldCheck size={20} />,
    desc: 'Official customs declaration & BOE',
    tone: '#16a34a',
    tone2: '#84cc16',
  },
  Transport: {
    icon: <Truck size={20} />,
    desc: 'Logistics, vessel, ports & mode',
    tone: '#ea580c',
    tone2: '#fb923c',
  },
  PaymentWorkflow: {
    icon: <CreditCard size={20} />,
    desc: 'Payment terms, due dates & approvals',
    tone: '#d97706',
    tone2: '#fbbf24',
  },
  BankDetails: {
    icon: <Landmark size={20} />,
    desc: 'Bank account, currency & references',
    tone: '#0284c7',
    tone2: '#6366f1',
  },
  GRNDocuments: {
    icon: <PackageCheck size={20} />,
    desc: 'Goods Receipt Note & warehouse docs',
    tone: '#059669',
    tone2: '#2dd4bf',
  },
  LetterOfCredit: {
    icon: <Award size={20} />,
    desc: 'LC number, bank & validity period',
    tone: '#7c3aed',
    tone2: '#ec4899',
  },
  Freight: {
    icon: <Container size={20} />,
    desc: 'Cargo freight & forwarder charges',
    tone: '#0284c7',
    tone2: '#06b6d4',
  },
  EPCG: {
    icon: <BadgePercent size={20} />,
    desc: 'EPCG licensing & customs incentive',
    tone: '#c026d3',
    tone2: '#f43f5e',
  },
  ScripDetails: {
    icon: <Ticket size={20} />,
    desc: 'Trade scrip, duty credit & port',
    tone: '#ca8a04',
    tone2: '#f59e0b',
  },
  CHAAgent: {
    icon: <UserCheck size={20} />,
    desc: 'Clearing agent & customs broker',
    tone: '#e11d48',
    tone2: '#f97316',
  },
};

export default function ShipmentWizard({ shipmentNo, readOnly = false }: { shipmentNo?: string; readOnly?: boolean }) {
  const { fetchWithAuth } = useAuth();
  const [data, setData] = useState<FormData>({});
  const [openList, setOpenList] = useState<number[]>([0]);
  const [active, setActive] = useState<number | null>(null);
  const [currencyPanelOpen, setCurrencyPanelOpen] = useState(false);
  const [saved, setSaved] = useState(shipmentNo ?? '');
  const [loading, setLoading] = useState(!!shipmentNo);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<Record<string, File>>({});
  const [message, setMessage] = useState({ text: '', error: false });
  const [masters, setMasters] = useState<Partial<Record<MasterType, MasterEntry[]>>>({});

  const loadMasters = useCallback(async () => {
    if (readOnly) return;
    try {
      const res = await fetchWithAuth(`${BASE_URL}/api/masters`);
      if (res.ok) setMasters(await res.json());
    } catch {
      // Master dropdowns remain editable as custom text if master fetch fails.
    }
  }, [fetchWithAuth, readOnly]);

  useEffect(() => {
    void loadMasters();
  }, [loadMasters]);

  const openAttachment = async (url: string) => {
    try {
      const res = await fetchWithAuth(url);
      if (!res.ok) throw new Error('Could not open attachment.');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Could not open attachment.', error: true });
    }
  };

  const attachmentKey = (tableName: string, rowKey: string | number, fieldKey: string) => `${tableName}:${rowKey}:${fieldKey}`;

  const selectAttachment = (tableName: string, rowKey: string | number, fieldKey: string, file: File) => {
    setPendingFiles((prev) => ({ ...prev, [attachmentKey(tableName, rowKey, fieldKey)]: file }));
  };

  const clearAttachment = (tableName: string, rowKey: string | number, fieldKey: string, poIndex?: number, localIdx?: number) => {
    setPendingFiles((prev) => {
      const next = { ...prev };
      delete next[attachmentKey(tableName, rowKey, fieldKey)];
      return next;
    });
    if (poIndex !== undefined && localIdx !== undefined) {
      setChildValue(tableName, poIndex, localIdx, fieldKey, '');
    } else {
      setValue(tableName, Number(rowKey), fieldKey, '');
    }
  };

  const removeRow = (tableName: string, rowIndex: number) => {
    setData((d) => {
      const next: FormData = { ...d, [tableName]: (d[tableName] ?? []).filter((_, x) => x !== rowIndex) };
      if (tableName === 'PurchaseOrder') {
        for (const child of CHILD_TABLES) {
          if (!next[child]) continue;
          next[child] = next[child]
            .filter((r) => Number(r.POIndex ?? 0) !== rowIndex)
            .map((r) => {
              const idx = Number(r.POIndex ?? 0);
              return idx > rowIndex ? { ...r, POIndex: String(idx - 1) } : r;
            });
        }
      }
      return next;
    });
    if (tableName === 'PurchaseOrder') {
      setPendingFiles((prev) => {
        const next: Record<string, File> = {};
        for (const [k, f] of Object.entries(prev)) {
          const [tbl, rk, fk] = k.split(':');
          if (tbl === 'PurchaseOrder') {
            const idx = Number(rk);
            if (idx < rowIndex) next[k] = f;
            else if (idx > rowIndex) next[attachmentKey(tbl, idx - 1, fk)] = f;
          } else if (CHILD_TABLES.has(tbl)) {
            const [pStr, lStr] = rk.split('-');
            const pIdx = Number(pStr);
            if (pIdx < rowIndex) next[k] = f;
            else if (pIdx > rowIndex) next[attachmentKey(tbl, `${pIdx - 1}-${lStr}`, fk)] = f;
          } else {
            next[k] = f;
          }
        }
        return next;
      });
    }
  };

  useEffect(() => {
    if (!shipmentNo) return;
    (async () => {
      try {
        const res = await fetchWithAuth(`${API}/${encodeURIComponent(shipmentNo)}`);
        if (!res.ok) throw new Error();
        const json: Record<string, Record<string, unknown>[]> = await res.json();
        const poList = json.PurchaseOrder ?? [];
        const poNoToIndex = new Map<string, number>();
        poList.forEach((po, idx) => {
          const poNum = po.PONumber == null ? '' : String(po.PONumber).trim();
          if (poNum && !poNoToIndex.has(poNum)) poNoToIndex.set(poNum, idx);
        });
        const maxPoIdx = Math.max(0, poList.length - 1);
        const proformaPoIndices = new Set<number>();
        const mappedEntries = Object.entries(json).map(([name, rows]) => [
          name,
          rows.map((r, idx) => {
            const mapped = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? '' : String(v)]));
            if (CHILD_TABLES.has(name)) {
              const poNoKey = (mapped.PO_No ?? '').trim();
              const resolved = poNoKey && poNoToIndex.has(poNoKey)
                ? poNoToIndex.get(poNoKey)!
                : Math.min(idx, maxPoIdx);
              mapped.POIndex = String(resolved);
              if (name === 'ProformaInvoice') proformaPoIndices.add(resolved);
            }
            return mapped;
          }),
        ]);
        const mappedObj = Object.fromEntries(mappedEntries) as FormData;
        if (mappedObj.PurchaseOrder) {
          mappedObj.PurchaseOrder = mappedObj.PurchaseOrder.map((po, idx) =>
            proformaPoIndices.has(idx) ? { ...po, HasProformaInvoice: '1' } : po
          );
        }
        setData(mappedObj);
      } catch {
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipmentNo]);

  // Auto-fill each Commercial Invoice row's Due days / Payment due date from the PO's Payment
  // Terms (same rule the dashboard and alerts use - see paymentDue.ts). Only touches a field
  // while it is still blank or still holds what we last auto-filled, so a manual edit sticks.
  const autoDueRef = useRef<Record<number, { days: string; date: string }>>({});
  useEffect(() => {
    const ciRows = data.CommercialInvoice ?? [];
    if (!ciRows.length) return;
    const poRows = data.PurchaseOrder ?? [];
    const terms = masters['payment-terms'] ?? [];
    const findByPO = (rows: Row[] | undefined, poIdx: number) =>
      (rows ?? []).find((r) => Number(r.POIndex ?? 0) === poIdx);

    let changed = false;
    const nextRows = ciRows.map((row, idx) => {
      const poIdx = Number(row.POIndex ?? 0);
      const po = poRows[poIdx];
      const term = (po?.PaymentTerms ?? '').trim();
      if (!term) return row;
      const master = terms.find((e) => e.name.trim().toLowerCase() === term.toLowerCase());
      const rule = ruleFromMaster(master, term);
      const bl = findByPO(data.Transport, poIdx);
      const boe = findByPO(data.BillOfEntry, poIdx);
      const pi = findByPO(data.ProformaInvoice, poIdx);
      const dueDate = computeDueDate(rule, {
        delivery: po?.DeliveryDateETD || po?.ExpectedDateETA,
        pi: pi?.ProformaInvoiceDate,
        invoice: row.CommercialInvoiceDate,
        bl: bl?.BLDate || bl?.BL_MAWBDate,
        boe: boe?.BOEDate,
      });
      const dueDays = rule.category === 'NET_DAYS' && rule.days != null ? String(rule.days) : '';

      const prev = autoDueRef.current[idx];
      const dateFree = !row.DueDateOfPayment || row.DueDateOfPayment === prev?.date;
      const daysFree = !row.DueDays || row.DueDays === prev?.days;

      let next = row;
      if (dueDate && dateFree && row.DueDateOfPayment !== dueDate) next = { ...next, DueDateOfPayment: dueDate };
      if (dueDays && daysFree && row.DueDays !== dueDays) next = { ...next, DueDays: dueDays };
      if (next !== row) {
        changed = true;
        autoDueRef.current[idx] = { days: next.DueDays ?? '', date: next.DueDateOfPayment ?? '' };
      }
      return next;
    });
    if (changed) setData((d) => ({ ...d, CommercialInvoice: nextRows }));
  }, [data.PurchaseOrder, data.CommercialInvoice, data.Transport, data.BillOfEntry, data.ProformaInvoice, masters]);

  const rowsOf = (name: string): Row[] => (data[name]?.length ? data[name] : [{}]);

  const shipCurrencyRates: Record<string, string> = {};
  for (const r of data.ShipmentCurrencyRate ?? []) {
    const code = String(r.CurrencyCode ?? '').trim().toUpperCase();
    const val = String(r.RateINR ?? '').trim();
    if (code && val) shipCurrencyRates[code] = val;
  }

  const defaultCurrencyRate = (code: string): string => {
    const upper = code.trim().toUpperCase();
    if (upper === 'INR') return '1';
    const matched = (masters.currencies ?? []).find((e) => e.name.toUpperCase() === upper);
    return matched?.rate_inr ? String(matched.rate_inr) : '';
  };

  const shipmentRateFor = (code: string): string => {
    const upper = code.trim().toUpperCase();
    if (upper === 'INR') return '1';
    return shipCurrencyRates[upper] ?? defaultCurrencyRate(upper);
  };

  const upsertShipmentRateRow = (rows: Row[], code: string, val: string): Row[] => {
    const filtered = rows.filter((r) => String(r.CurrencyCode ?? '').trim().toUpperCase() !== code);
    if (val.trim() === '') return filtered;
    return [...filtered, { CurrencyCode: code, RateINR: val }];
  };

  const applyShipmentRatesMap = (nextRates: Record<string, string>) => {
    setData((d) => {
      const nextRateRows: Row[] = Object.entries(nextRates)
        .filter(([code, val]) => code !== 'INR' && val.trim() !== '')
        .map(([CurrencyCode, RateINR]) => ({ CurrencyCode, RateINR }));
      const poRows = (d.PurchaseOrder ?? []).map((po) => {
        const cur = String(po.POCurrency ?? '').trim().toUpperCase();
        if (cur && cur !== 'INR' && nextRates[cur]) {
          return { ...po, ExchangeRate: nextRates[cur] };
        }
        return po;
      });
      return { ...d, ShipmentCurrencyRate: nextRateRows, ...(d.PurchaseOrder ? { PurchaseOrder: poRows } : {}) };
    });
  };

  const setShipmentCurrencyRate = (code: string, val: string) => {
    const upper = code.trim().toUpperCase();
    if (upper === 'INR') return;
    setData((d) => {
      const nextRateRows = upsertShipmentRateRow(d.ShipmentCurrencyRate ?? [], upper, val);
      const poRows = (d.PurchaseOrder ?? []).map((po) =>
        String(po.POCurrency ?? '').trim().toUpperCase() === upper
          ? { ...po, ExchangeRate: val || defaultCurrencyRate(upper) }
          : po,
      );
      return { ...d, ShipmentCurrencyRate: nextRateRows, ...(d.PurchaseOrder ? { PurchaseOrder: poRows } : {}) };
    });
  };

  const setValue = (name: string, i: number, key: string, value: string) => {
    if (key === 'ShipmentNo') setMessage({ text: '', error: false });
    setData((d) => {
      const rows = d[name]?.length ? [...d[name]] : [{}];
      rows[i] = { ...rows[i], [key]: value };
      if (name === 'PurchaseOrder' && key === 'ExchangeRate') {
        const poCur = String(rows[i].POCurrency ?? '').trim().toUpperCase();
        if (poCur && poCur !== 'INR') {
          const nextRateRows = upsertShipmentRateRow(d.ShipmentCurrencyRate ?? [], poCur, value);
          return { ...d, [name]: rows, ShipmentCurrencyRate: nextRateRows };
        }
      }
      return { ...d, [name]: rows };
    });
  };

  const childRowsForPO = (name: string, poIndex: number): Row[] => {
    const matched = (data[name] ?? []).filter((r) => Number(r.POIndex ?? 0) === poIndex);
    return matched.length ? matched : [{ POIndex: String(poIndex) }];
  };

  const setChildValue = (name: string, poIndex: number, localIdx: number, key: string, value: string) =>
    setData((d) => {
      const all = [...(d[name] ?? [])];
      const matchingIndices = all.reduce<number[]>((acc, r, idx) => {
        if (Number(r.POIndex ?? 0) === poIndex) acc.push(idx);
        return acc;
      }, []);
      while (matchingIndices.length <= localIdx) {
        all.push({ POIndex: String(poIndex) });
        matchingIndices.push(all.length - 1);
      }
      const targetIdx = matchingIndices[localIdx];
      all[targetIdx] = { ...all[targetIdx], POIndex: String(poIndex), [key]: value };
      return { ...d, [name]: all };
    });

  const addChildRowForPO = (name: string, poIndex: number) =>
    setData((d) => {
      const existing = d[name] ?? [];
      const hasAny = existing.some((r) => Number(r.POIndex ?? 0) === poIndex);
      const additions = hasAny ? [{ POIndex: String(poIndex) }] : [{ POIndex: String(poIndex) }, { POIndex: String(poIndex) }];
      return { ...d, [name]: [...existing, ...additions] };
    });

  const removeChildRowForPO = (name: string, poIndex: number, localIdx: number) => {
    setData((d) => {
      const all = [...(d[name] ?? [])];
      let seen = 0;
      const filtered = all.filter((r) => {
        if (Number(r.POIndex ?? 0) !== poIndex) return true;
        const keep = seen !== localIdx;
        seen += 1;
        return keep;
      });
      return { ...d, [name]: filtered };
    });
    setPendingFiles((prev) => {
      const next: Record<string, File> = {};
      for (const [k, f] of Object.entries(prev)) {
        const [tbl, rk, fk] = k.split(':');
        if (tbl !== name) {
          next[k] = f;
          continue;
        }
        const [pStr, lStr] = rk.split('-');
        if (Number(pStr) !== poIndex) {
          next[k] = f;
          continue;
        }
        const lIdx = Number(lStr);
        if (lIdx < localIdx) next[k] = f;
        else if (lIdx > localIdx) next[attachmentKey(tbl, `${poIndex}-${lIdx - 1}`, fk)] = f;
      }
      return next;
    });
  };

  const toggle = (i: number) => {
    setOpenList((list) => (list.includes(i) ? list.filter((x) => x !== i) : [...list, i]));
  };

  const dialogOpen = active !== null;
  useEffect(() => {
    if (!dialogOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setActive(null);
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [dialogOpen]);

  const progress = (table: Table): 'done' | 'part' | 'none' => {
    const keys = table.fields.filter((f) => f.type !== 'c' && f.type !== 'f').map((f) => f.key);
    if (CHILD_TABLES.has(table.name)) {
      const poList = rowsOf('PurchaseOrder');
      const targetPOs = table.name === 'ProformaInvoice'
        ? poList.map((po, idx) => ({ po, idx })).filter(({ po }) => po.HasProformaInvoice === '1')
        : poList.map((po, idx) => ({ po, idx }));
      if (!targetPOs.length) return 'none';
      const relevantRows = targetPOs.flatMap(({ idx }) => childRowsForPO(table.name, idx));
      if (!relevantRows.some((r) => keys.some((k) => r[k]))) return 'none';
      return relevantRows.every((r) => keys.every((k) => r[k])) ? 'done' : 'part';
    }
    const rows = data[table.name] ?? [];
    if (!rows.some((r) => keys.some((k) => r[k]))) return 'none';
    return rows.every((r) => keys.every((k) => r[k])) ? 'done' : 'part';
  };

  const completedCount = TABLES.filter((t) => progress(t) === 'done').length;
  const attachmentCount =
    Object.keys(pendingFiles).length +
    TABLES.reduce((sum, table) => {
      const fileKeys = table.fields.filter((f) => f.type === 'f').map((f) => f.key);
      if (!fileKeys.length) return sum;
      return (
        sum +
        (data[table.name] ?? []).reduce(
          (rowSum, row) => rowSum + fileKeys.filter((k) => Boolean(row[k])).length,
          0
        )
      );
    }, 0);

  const currentShipmentNo = (data.Shipment?.[0]?.ShipmentNo ?? saved ?? '').trim();

  const save = async () => {
    const no = (data.Shipment?.[0]?.ShipmentNo ?? '').trim();
    if (!no) {
      setActive(0);
      setMessage({ text: 'Enter the shipment no before saving.', error: true });
      return;
    }
    setBusy(true);
    setMessage({ text: '', error: false });
    try {
      const payload: FormData = Object.fromEntries(
        Object.entries(data).map(([k, rows]) => [k, rows.map((r) => ({ ...r }))])
      );
      const poList = payload.PurchaseOrder ?? [];
      if (payload.ProformaInvoice) {
        payload.ProformaInvoice = payload.ProformaInvoice.filter((r) => {
          const poIdx = Number(r.POIndex ?? 0);
          return poList[poIdx]?.HasProformaInvoice === '1';
        });
      }
      for (const child of CHILD_TABLES) {
        if (!payload[child]) continue;
        payload[child] = payload[child].map((r) => {
          const poIdx = Number(r.POIndex ?? 0);
          const poNum = (poList[poIdx]?.PONumber ?? '').trim();
          return poNum ? { ...r, PO_No: poNum } : r;
        });
      }
      if (payload.PurchaseOrder) {
        payload.PurchaseOrder = payload.PurchaseOrder.map(({ HasProformaInvoice: _uiOnly, ...rest }) => rest);
      }
      const pendingEntries = Object.entries(pendingFiles);
      if (pendingEntries.length) {
        for (const [key, file] of pendingEntries) {
          const [tableName, rowKey, fieldKey] = key.split(':');
          const form = new window.FormData();
          form.append('file', file);
          const upRes = await fetchWithAuth(
            `${API}/attachments?section=${encodeURIComponent(tableName)}&shipment_no=${encodeURIComponent(no)}`,
            { method: 'POST', body: form }
          );
          const upJson = await upRes.json().catch(() => ({}));
          if (!upRes.ok) {
            throw new Error(typeof upJson.detail === 'string' ? upJson.detail : `Could not upload ${file.name}.`);
          }
          const uploadedUrl = upJson.absoluteUrl ?? upJson.url ?? '';
          if (CHILD_TABLES.has(tableName)) {
            const [pStr, lStr] = rowKey.split('-');
            const poIndex = Number(pStr);
            const localIdx = Number(lStr);
            const all = [...(payload[tableName] ?? [])];
            const matchingIndices = all.reduce<number[]>((acc, r, idx) => {
              if (Number(r.POIndex ?? 0) === poIndex) acc.push(idx);
              return acc;
            }, []);
            while (matchingIndices.length <= localIdx) {
              all.push({ POIndex: String(poIndex) });
              matchingIndices.push(all.length - 1);
            }
            const targetIdx = matchingIndices[localIdx];
            all[targetIdx] = { ...all[targetIdx], POIndex: String(poIndex), [fieldKey]: uploadedUrl };
            payload[tableName] = all;
          } else {
            const rowIndex = Number(rowKey);
            const rows = payload[tableName]?.length ? [...payload[tableName]] : [{}];
            rows[rowIndex] = { ...rows[rowIndex], [fieldKey]: uploadedUrl };
            payload[tableName] = rows;
          }
        }
        setData(payload);
        setPendingFiles({});
      }

      const res = await fetchWithAuth(saved ? `${API}/${encodeURIComponent(saved)}` : API, {
        method: saved ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof json.detail === 'string' ? json.detail : 'Could not save the shipment.');
      setSaved(no);
      setMessage({ text: `Shipment ${no} saved.`, error: false });
      void loadMasters();
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Could not save the shipment.', error: true });
    } finally {
      setBusy(false);
    }
  };

  const control = (
    table: Table,
    f: Field,
    rowKey: string | number,
    row: Row,
    onFieldChange: (fieldKey: string, val: string) => void,
    poIndex?: number,
    localIdx?: number,
  ) => {
    const common = {
      id: `${table.name}-${f.key}-${rowKey}`,
      className: 'sw-input',
      value: row[f.key] ?? '',
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onFieldChange(f.key, e.target.value),
    };
    const masterType = FIELD_MASTER_MAP[f.key];
    if (masterType) {
      const entries = masters[masterType] ?? [];
      const options = entries.map((entry) => ({
        value: entry.name,
        label: (masterType === 'vendors' || masterType === 'cha-agents') && entry.code ? `${entry.name} (${entry.code})` : entry.name,
      }));
      return (
        <SearchableSelect
          className="sw-input"
          value={common.value}
          options={options}
          allowCustom={f.key !== 'PaymentTerms' && masterType !== 'currencies'}
          disabled={busy}
          ariaLabel={f.label}
          placeholder={`Select ${f.label.toLowerCase()}`}
          style={{ height: 40, borderRadius: 8 }}
          onChange={(selected) => {
            onFieldChange(f.key, selected);
            const codeField = CODE_FIELD_FOR_MASTER[f.key];
            if (codeField) {
              const matched = entries.find((e) => e.name === selected);
              if (matched?.code) onFieldChange(codeField, matched.code);
            }
            if (f.key === 'POCurrency') {
              const upper = selected.trim().toUpperCase();
              const rate = shipmentRateFor(upper);
              if (rate) onFieldChange('ExchangeRate', rate);
            }
          }}
        />
      );
    }
    if (f.type === 's')
      return (
        <select {...common}>
          <option value="">Select {f.label.toLowerCase()}</option>
          {f.options.map((o) => <option key={o}>{o}</option>)}
        </select>
      );
    if (f.type === 'c')
      return <input id={common.id} type="checkbox" checked={row[f.key] === '1'} onChange={(e) => onFieldChange(f.key, e.target.checked ? '1' : '0')} />;
    if (f.type === 'f') {
      const uploadId = `${common.id}-file`;
      const pending = pendingFiles[attachmentKey(table.name, rowKey, f.key)];
      const existingUrl = common.value;
      const savedName = existingUrl ? decodeURIComponent(existingUrl.split('/').pop() || 'Attachment').replace(/^[0-9a-f]{32}_/i, '') : '';
      return (
        <div className="sw-attach">
          <label htmlFor={uploadId} className="sw-upload-btn">
            <Upload size={15} /> {pending || existingUrl ? 'Change file' : 'Upload file'}
            <input
              id={uploadId}
              type="file"
              hidden
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) selectAttachment(table.name, rowKey, f.key, file);
              }}
            />
          </label>
          {(pending || existingUrl) && (
            <span className="sw-file-chip">
              <FileText size={14} />
              <span className="sw-file-name" title={pending ? pending.name : existingUrl}>
                {pending ? pending.name : savedName}
              </span>
              {!pending && /^https?:\/\//i.test(existingUrl) && (
                existingUrl.includes('/api/register/attachments/') ? (
                  <button type="button" className="sw-file-action" title="Open attachment" onClick={() => void openAttachment(existingUrl)}>
                    <ExternalLink size={13} />
                  </button>
                ) : (
                  <a href={existingUrl} target="_blank" rel="noreferrer" className="sw-file-action" title="Open attachment">
                    <ExternalLink size={13} />
                  </a>
                )
              )}
              <button
                type="button"
                className="sw-file-action"
                title="Remove attachment"
                onClick={() => clearAttachment(table.name, rowKey, f.key, poIndex, localIdx)}
              >
                <X size={14} />
              </button>
            </span>
          )}
        </div>
      );
    }
    return (
      <input
        {...common}
        type={f.type === 'd' ? 'date' : f.type === 'n' ? 'number' : 'text'}
        step={f.key === 'DueDays' ? 1 : 'any'}
        placeholder={`Enter ${f.label.toLowerCase()}`}
        readOnly={f.key === 'ShipmentNo' && !!saved}
      />
    );
  };

  const display = (f: Field, v: string, pending?: File) => {
    if (f.type === 'c') return v === '1' ? 'Yes' : 'No';
    if (f.type === 'd') return v.split('-').reverse().join('-');
    if (f.type === 'f') {
      if (pending) return `${pending.name} (will upload on save)`;
      if (/^https?:\/\//i.test(v)) {
        return v.includes('/api/register/attachments/') ? (
          <button type="button" className="sw-link" style={{ marginTop: 0 }} onClick={() => void openAttachment(v)}>
            Open attachment
          </button>
        ) : (
          <a href={v} target="_blank" rel="noreferrer">Open attachment</a>
        );
      }
    }
    return v;
  };

  const formLines = (table: Table, cell: (f: Field) => React.ReactNode, extra?: { after: string; node: React.ReactNode }) => (
    <div className="sw-lines">
      {Array.from(new Set(table.fields.map((f) => f.line))).map((line) => {
        const fields = table.fields.filter((f) => f.line === line);
        return (
          <div key={line} className="sw-line">
            {fields.map(cell)}
            {extra && fields.some((f) => f.key === extra.after) && extra.node}
          </div>
        );
      })}
    </div>
  );

  const poLabel = (poIdx: number) => {
    const po = rowsOf('PurchaseOrder')[poIdx];
    const poNum = po?.PONumber?.trim();
    return poNum ? `PO ${poIdx + 1} (${poNum})` : `PO ${poIdx + 1}`;
  };

  const summary = (tables: Table[]) => {
    const poList = rowsOf('PurchaseOrder');
    const blocks = tables.flatMap((table) => {
      if (CHILD_TABLES.has(table.name)) {
        const targetPOs = table.name === 'ProformaInvoice'
          ? poList.map((_, idx) => idx).filter((idx) => poList[idx]?.HasProformaInvoice === '1')
          : poList.map((_, idx) => idx);
        return targetPOs.flatMap((poIdx) =>
          childRowsForPO(table.name, poIdx).map((row, localIdx) => {
            const rk = `${poIdx}-${localIdx}`;
            const filled = table.fields.filter(
              (f) => (f.type === 'f' && pendingFiles[attachmentKey(table.name, rk, f.key)]) || (row[f.key] && !(f.type === 'c' && row[f.key] === '0'))
            );
            if (!filled.length) return null;
            return (
              <section key={`${table.name}-${rk}`}>
                <h4>
                  {table.title} — {poLabel(poIdx)}{localIdx > 0 ? ` (#${localIdx + 1})` : ''}
                </h4>
                <dl className="sw-grid">
                  {filled.map((f) => (
                    <div key={f.key}>
                      <dt>{f.label}</dt>
                      <dd>{display(f, row[f.key] ?? '', f.type === 'f' ? pendingFiles[attachmentKey(table.name, rk, f.key)] : undefined)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })
        );
      }
      return rowsOf(table.name).map((row, i) => {
        const filled = table.fields.filter((f) => (f.type === 'f' && pendingFiles[attachmentKey(table.name, i, f.key)]) || (row[f.key] && !(f.type === 'c' && row[f.key] === '0')));
        if (!filled.length) return null;
        return (
          <section key={`${table.name}-${i}`}>
            <h4>{table.title}{i > 0 ? ` ${i + 1}` : ''}</h4>
            <dl className="sw-grid">
              {filled.map((f) => <div key={f.key}><dt>{f.label}</dt><dd>{display(f, row[f.key] ?? '', f.type === 'f' ? pendingFiles[attachmentKey(table.name, i, f.key)] : undefined)}</dd></div>)}
            </dl>
          </section>
        );
      });
    }).filter(Boolean);
    return blocks.length ? blocks : <p className="sw-muted">Nothing entered yet.</p>;
  };

  if (loading) return <p style={{ padding: 24 }}>Loading shipment…</p>;
  if (loadFailed) return <p role="alert" style={{ padding: 24 }}>Could not load this shipment. Check the connection and open it again.</p>;

  const fieldsFor = (table: Table) => (
    <>
      {CHILD_TABLES.has(table.name) ? (
        <section>
          {(() => {
            const poList = rowsOf('PurchaseOrder');
            const targetPOs = table.name === 'ProformaInvoice'
              ? poList.map((po, idx) => ({ po, idx })).filter(({ po }) => po.HasProformaInvoice === '1')
              : poList.map((po, idx) => ({ po, idx }));
            if (!targetPOs.length) {
              return (
                <p className="sw-muted">
                  Proforma invoice is not enabled for any PO. Tick &ldquo;Proforma invoice required&rdquo; in Purchase order if needed.
                </p>
              );
            }
            return targetPOs.map(({ idx: poIdx }) => (
              <div key={poIdx} className="sw-po-group">
                <div className="sw-po-badge">{poLabel(poIdx)}</div>
                {childRowsForPO(table.name, poIdx).map((row, localIdx) => {
                  const rk = `${poIdx}-${localIdx}`;
                  return (
                    <div key={rk} className="sw-row">
                      {formLines(table, (f) => (
                        <div key={f.key}>
                          <label htmlFor={`${table.name}-${f.key}-${rk}`}>{f.label}</label>
                          {control(
                            table,
                            f,
                            rk,
                            row,
                            (fieldKey, val) => setChildValue(table.name, poIdx, localIdx, fieldKey, val),
                            poIdx,
                            localIdx,
                          )}
                        </div>
                      ))}
                      {localIdx > 0 && (
                        <button type="button" className="sw-link" onClick={() => removeChildRowForPO(table.name, poIdx, localIdx)}>
                          <Trash2 size={15} /> Remove
                        </button>
                      )}
                    </div>
                  );
                })}
                <button type="button" className="sw-link" onClick={() => addChildRowForPO(table.name, poIdx)}>
                  <Plus size={15} /> Add another {table.title} for {poLabel(poIdx)}
                </button>
              </div>
            ));
          })()}
        </section>
      ) : (
        <section>
          {rowsOf(table.name).map((row, i) => (
            <div key={i} className="sw-row">
              {formLines(
                table,
                (f) => (
                  <div key={f.key}>
                    <label htmlFor={`${table.name}-${f.key}-${i}`}>{f.label}{f.key === 'ShipmentNo' && <em> *</em>}</label>
                    {control(table, f, i, row, (fieldKey, val) => setValue(table.name, i, fieldKey, val))}
                  </div>
                ),
                table.name === 'PurchaseOrder'
                  ? {
                      after: 'ExchangeRate',
                      node: (
                        <div>
                          <label>PO value in ₹</label>
                          <output className="sw-input sw-total">
                            {Number(row.TotalPOValue) && (row.POCurrency === 'INR' || Number(row.ExchangeRate))
                              ? (Number(row.TotalPOValue) * (row.POCurrency === 'INR' ? 1 : Number(row.ExchangeRate))).toLocaleString('en-IN', { maximumFractionDigits: 2 })
                              : 'Enter PO value and rate'}
                          </output>
                        </div>
                      ),
                    }
                  : undefined,
              )}
              {i > 0 && (
                <button type="button" className="sw-link" onClick={() => removeRow(table.name, i)}>
                  <Trash2 size={15} /> Remove
                </button>
              )}
            </div>
          ))}
          {table.name === 'Shipment' && shipmentCurrencySection('ship-step-rate')}
          {table.name !== 'Shipment' && (
            <button type="button" className="sw-link" onClick={() => setData((d) => ({ ...d, [table.name]: [...rowsOf(table.name), {}] }))}>
              <Plus size={15} /> Add another {table.title}
            </button>
          )}
        </section>
      )}
    </>
  );

  const shipmentCurrencySection = (idPrefix: string, collapsible = false) => {
    const nonInr = (masters.currencies ?? []).filter((c) => c.name.toUpperCase() !== 'INR');
    if (!nonInr.length) return null;
    const overriddenCount = nonInr.filter((c) => {
      const code = c.name.toUpperCase();
      const defVal = c.rate_inr ? String(c.rate_inr) : '1';
      return shipCurrencyRates[code] !== undefined && shipCurrencyRates[code] !== defVal;
    }).length;
    const isExpanded = !collapsible || currencyPanelOpen;

    return (
      <div className="sw-card-wrap" style={{ marginTop: 14, '--step-tone': '#2563eb', '--step-tone2': '#6366f1' } as React.CSSProperties}>
        {collapsible ? (
          <button
            type="button"
            className="sw-card-head"
            aria-expanded={isExpanded}
            onClick={() => setCurrencyPanelOpen((o) => !o)}
          >
            <span className="sw-icon-box" style={{ color: '#2563eb', background: '#2563eb1a', borderColor: '#2563eb44' }}>
              <Coins size={18} />
            </span>
            <span className="sw-card-text">
              <b>Update Currency Rates (₹ INR)</b>
              <small>Set INR exchange rates for this shipment (pre-filled with common defaults)</small>
            </span>
            <span className={`sw-pill${overriddenCount ? ' part' : ''}`}>
              <span className="sw-pill-dot" />
              {overriddenCount ? `${overriddenCount} Custom` : 'Defaults'}
            </span>
            <span className="sw-chev">{isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</span>
          </button>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '12px 16px 0' }}>
            <span className="sw-po-badge" style={{ marginBottom: 0 }}>
              Update Currency Rates (₹ INR per 1 unit)
            </span>
            <span className="sw-muted">
              Pre-filled from common defaults. Edit here to set rates specific to this shipment.
            </span>
          </div>
        )}
        {isExpanded && (
          <div className="sw-body">
            <div className="sw-grid">
              {nonInr.map((c) => {
                const code = c.name.toUpperCase();
                const defVal = c.rate_inr ? String(c.rate_inr) : '1';
                const overridden = shipCurrencyRates[code] !== undefined && shipCurrencyRates[code] !== defVal;
                const displayVal = shipCurrencyRates[code] ?? defVal;
                return (
                  <div key={code}>
                    <label htmlFor={`${idPrefix}-${code}`}>
                      {code} in ₹{' '}
                      <span className="sw-muted" style={{ fontWeight: 400 }}>
                        ({overridden ? `Custom · Default ₹${defVal}` : `Default ₹${defVal}`})
                      </span>
                    </label>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input
                        id={`${idPrefix}-${code}`}
                        type="number"
                        min="0.0001"
                        step="0.0001"
                        className="sw-input"
                        value={displayVal}
                        onChange={(e) => setShipmentCurrencyRate(code, e.target.value)}
                      />
                      {overridden && (
                        <button
                          type="button"
                          className="sw-link"
                          style={{ marginTop: 0, whiteSpace: 'nowrap' }}
                          onClick={() => setShipmentCurrencyRate(code, '')}
                          title={`Reset ${code} to default ₹${defVal}`}
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const stateText = { done: 'Complete', part: 'In progress', none: 'Not started' };

  const metaFor = (name: string) =>
    STEP_META[name] ?? { icon: <FileText size={20} />, desc: 'Enter section details', tone: '#2563eb', tone2: '#6366f1' };

  const statusPill = (state: 'done' | 'part' | 'none') => (
    <span className={`sw-pill ${state}`}>
      <span className="sw-pill-dot" />
      {stateText[state]}
    </span>
  );

  // Reusable circular step tracker - color always follows completion state (done/part/none),
  // never a per-section color, so the same status always reads the same way.
  const circleTracker = (compact = false) => (
    <div className={`sw-progress-track${compact ? ' compact' : ''}`} aria-label="Step progress">
      {TABLES.map((t, idx) => {
        const st = progress(t);
        const isActive = active === idx;
        return (
          <React.Fragment key={t.name}>
            <div className="sw-track-item">
              <button
                type="button"
                className={`sw-track-dot ${st}${isActive ? ' active' : ''}`}
                title={`${idx + 1}. ${t.title} (${stateText[st]})`}
                onClick={() => setActive(idx)}
              >
                {st === 'done' ? <Check size={compact ? 11 : 13} strokeWidth={3} /> : idx + 1}
              </button>
              {!compact && <small className="sw-track-label">{SHORT_NAME[t.name] ?? t.title}</small>}
            </div>
            {idx < TABLES.length - 1 && <span className={`sw-track-line${st === 'done' ? ' done' : ''}`} />}
          </React.Fragment>
        );
      })}
    </div>
  );

  // View mode: expandable colorful card
  const step = (s: number) => {
    const table = TABLES[s];
    const open = openList.includes(s);
    const state = progress(table);
    const meta = metaFor(table.name);
    return (
      <div
        key={table.name}
        className={`sw-card-wrap ${state}${open ? ' open' : ''}`}
        style={{ '--step-tone': meta.tone, '--step-tone2': meta.tone2 } as React.CSSProperties}
      >
        <button type="button" className="sw-card-head" aria-expanded={open} onClick={() => toggle(s)}>
          <span
            className={`sw-num ${state}`}
            style={state === 'done' ? undefined : { background: `linear-gradient(135deg, ${meta.tone}, ${meta.tone2})` }}
          >
            {state === 'done' ? <Check size={16} /> : s + 1}
          </span>
          <span
            className="sw-icon-box"
            style={{ color: meta.tone, background: `${meta.tone}1a`, borderColor: `${meta.tone}44` }}
          >
            {meta.icon}
          </span>
          <span className="sw-card-text">
            <b>{table.title}</b>
            <small>{meta.desc}</small>
          </span>
          {statusPill(state)}
          <span className="sw-chev">{open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</span>
        </button>
        {open && <div className="sw-body">{summary([table])}</div>}
      </div>
    );
  };

  // Entry mode: colorful graphical step card
  const tile = (s: number) => {
    const table = TABLES[s];
    const state = progress(table);
    const meta = metaFor(table.name);
    return (
      <button
        key={table.name}
        type="button"
        className={`sw-tile ${state}${active === s ? ' active' : ''}`}
        style={{ '--step-tone': meta.tone, '--step-tone2': meta.tone2 } as React.CSSProperties}
        aria-haspopup="dialog"
        onClick={() => setActive(s)}
      >
        <span
          className={`sw-num ${state}`}
          style={state === 'done' ? undefined : { background: `linear-gradient(135deg, ${meta.tone}, ${meta.tone2})`, boxShadow: `0 4px 10px ${meta.tone}38` }}
        >
          {state === 'done' ? <Check size={16} /> : s + 1}
        </span>
        <span
          className="sw-icon-box"
          style={{ color: meta.tone, background: `${meta.tone}1a`, borderColor: `${meta.tone}44` }}
        >
          {meta.icon}
        </span>
        <span className="sw-card-text">
          <b>{table.title}</b>
          <small>{meta.desc}</small>
        </span>
        {statusPill(state)}
        <span className="sw-chev" style={{ color: meta.tone }}><ChevronRight size={18} /></span>
      </button>
    );
  };

  const note = message.text && <p role={message.error ? 'alert' : 'status'} className={`sw-msg${message.error ? ' err' : ''}`}>{message.text}</p>;

  const dialog = () => {
    if (active === null) return null;
    const table = TABLES[active];
    const meta = metaFor(table.name);
    const state = progress(table);
    const pct = Math.round(((active + 1) / TABLES.length) * 100);

    return createPortal(
      <div className="sw sw-back" onClick={(e) => e.target === e.currentTarget && setActive(null)}>
        <style>{CSS}</style>
        <div
          className="sw-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={table.title}
          style={{ '--step-tone': meta.tone, '--step-tone2': meta.tone2 } as React.CSSProperties}
        >
          {/* Vibrant gradient top bar */}
          <div className="sw-dialog-progress">
            <span style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${meta.tone}, ${meta.tone2})` }} />
          </div>

          <header
            style={{
              background: `linear-gradient(135deg, ${meta.tone} 0%, ${meta.tone2} 100%)`,
              color: '#fff',
            }}
          >
            <div className="sw-dialog-title">
              <span className="sw-dialog-num">
                {state === 'done' ? <Check size={18} strokeWidth={3} /> : active + 1}
              </span>
              <span className="sw-dialog-icon">
                {meta.icon}
              </span>
              <div>
                <div className="sw-dialog-heading">
                  <h3>{table.title}</h3>
                  <span className="sw-dialog-pill">{stateText[state]}</span>
                </div>
                <p>{meta.desc}</p>
              </div>
            </div>
            <button type="button" className="sw-close-btn" aria-label="Close" onClick={() => setActive(null)}>
              <X size={20} />
            </button>
          </header>

          {/* Centered circular step tracker inside dialog */}
          <div className="sw-dialog-stepper">
            {circleTracker(true)}
          </div>

          <div key={table.name} className="sw-body sw-dialog-body">
            {fieldsFor(table)}
          </div>

          <footer>
            <div className="sw-dialog-foot-left">
              <span
                className="sw-step-badge"
                style={{ background: `${meta.tone}1c`, color: meta.tone, border: `1px solid ${meta.tone}44` }}
              >
                Step {active + 1} of {TABLES.length}
              </span>
              {note}
            </div>
            <div className="sw-actions">
              {active > 0 && (
                <button type="button" className="sw-btn ghost" onClick={() => setActive(active - 1)}>
                  <ArrowLeft size={16} /> Back
                </button>
              )}
              {active < TABLES.length - 1 && (
                <button
                  type="button"
                  className="sw-btn"
                  style={{ background: `linear-gradient(135deg, ${meta.tone}, ${meta.tone2})`, borderColor: meta.tone }}
                  onClick={() => setActive(active + 1)}
                >
                  Next <ArrowRight size={16} />
                </button>
              )}
              <button type="button" className="sw-btn done-btn" onClick={() => setActive(null)}>
                <Check size={16} /> Done
              </button>
            </div>
          </footer>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <div className="sw">
      <style>{CSS}</style>

      {readOnly && (
        <Tracker
          status={data.Shipment?.[0]?.Status}
          mode={data.Transport?.[0]?.ShipmentMode}
          notes={[
            data.PurchaseOrder?.[0]?.CountryOfOrigin,
            data.Transport?.[0]?.ShipmentMode,
            data.Transport?.[0]?.PortOfDelivery,
            data.CHAAgent?.[0]?.CHAAgentName,
            data.GRNDocuments?.[0]?.GRNNumber,
          ]}
        />
      )}

      {readOnly ? (
        <div>
          <button type="button" className="sw-link" style={{ marginBottom: 12 }} onClick={() => setOpenList(openList.length === TABLES.length ? [] : TABLES.map((_, i) => i))}>
            {openList.length === TABLES.length ? 'Shrink all' : 'Expand all'}
          </button>
          <div className="sw-view-list">{TABLES.map((_, i) => step(i))}</div>
        </div>
      ) : (
        <>
          {/* Colorful Hero Banner & Centered Circular Tracker */}
          <div className="sw-hero">
            <div className="sw-hero-top">
              <div className="sw-hero-title">
                <span className="sw-hero-badge"><Ship size={18} /></span>
                <div>
                  <h2>Shipment Registration</h2>
                </div>
              </div>
              <div className="sw-hero-stats">
                <div className="sw-stat s-blue">
                  <span>Total Steps</span>
                  <strong>{TABLES.length}</strong>
                </div>
                <div className="sw-stat s-purple">
                  <span>Status</span>
                  <strong>{saved ? 'Saved' : 'Draft'}</strong>
                </div>
                <div className="sw-stat s-green">
                  <span>Completed</span>
                  <strong>{completedCount}/{TABLES.length}</strong>
                </div>
                <div className="sw-stat s-amber">
                  <span>Shipment ID</span>
                  <strong>{currentShipmentNo || '[Pending]'}</strong>
                </div>
              </div>
            </div>

            {circleTracker(false)}
          </div>

          {/* Colorful Summary Strip */}
          <div className="sw-meta-strip">
            <div className="sw-meta-chip c-blue">
              <FileText size={15} /> <b>{TABLES.length} Sequential Steps</b>
            </div>
            <div className="sw-meta-chip c-green">
              <Check size={15} /> Completed: <b>{completedCount}/{TABLES.length}</b>
            </div>
            <div className="sw-meta-chip c-purple">
              <Paperclip size={15} /> Attachments: <b>{attachmentCount}</b>
            </div>
            <div className="sw-meta-chip c-amber right">
              Draft Status: <b>{saved ? `Saved (${saved})` : 'Pending Save'}</b>
            </div>
          </div>

          {/* 2-Column Vibrant Graphical Cards Grid */}
          <div className="sw-cols">
            {[0, 7].map((start) => (
              <div key={start} className="sw-col">
                {TABLES.slice(start, start + 7).map((_, i) => tile(start + i))}
              </div>
            ))}
          </div>

          {shipmentCurrencySection('ship-bottom-rate', true)}

          {/* Footer Action Bar */}
          <div className="sw-submit">
            <div className="sw-submit-left">
              {active === null && note}
            </div>
            <div className="sw-actions">
              <button
                type="button"
                className="sw-btn primary-grad"
                disabled={busy}
                onClick={save}
              >
                <Save size={16} /> {busy ? 'Saving…' : 'Save & Submit'}
              </button>
              {!saved && (
                <button
                  type="button"
                  className="sw-btn ghost"
                  disabled={busy}
                  onClick={() => {
                    setData({});
                    setPendingFiles({});
                    setMessage({ text: '', error: false });
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          {dialog()}
        </>
      )}
    </div>
  );
}

const CSS = `
.sw {
  font-family: var(--font-family, inherit);
  --ac: var(--accent-blue, #2563eb);
  --ac-soft: rgba(37, 99, 235, 0.12);
  --ln: var(--border, #d6dfee);
  --surface: var(--bg-secondary, #f4f7ff);
  --card: var(--bg-card, #ffffff);
  --text: var(--text-primary, #0f1c3f);
  --muted: var(--text-secondary, #64748b);
  --green: #10b981;
  --amber: #f59e0b;
  color: var(--text);
  background: var(--card);
  padding: 20px;
  border-radius: 16px;
  container-type: inline-size;
}
.sw button { font: inherit; cursor: pointer; background: none; border: 0; color: inherit; }
.sw button:focus-visible { outline: 2px solid var(--ac); outline-offset: 2px; }
.sw svg { flex: none; }

/* Colorful Hero Banner */
.sw-hero {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px 22px;
  margin-bottom: 14px;
  border: 1px solid rgba(37, 99, 235, 0.25);
  border-radius: 14px;
  background: linear-gradient(135deg, rgba(37, 99, 235, 0.10) 0%, rgba(124, 58, 237, 0.08) 50%, rgba(14, 165, 233, 0.10) 100%);
}
.sw-hero-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}
.sw-hero-title { display: flex; align-items: center; gap: 12px; }
.sw-hero-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: linear-gradient(135deg, #2563eb, #7c3aed);
  color: #fff;
  box-shadow: 0 6px 14px rgba(37, 99, 235, 0.35);
}
.sw-hero h2 { margin: 0; font-size: var(--font-size-body); font-weight: 700; color: var(--text); }
.sw-hero-title p { margin: 2px 0 0; font-size: var(--font-size-micro); color: var(--muted); }

/* Hero Stat Pills */
.sw-hero-stats { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.sw-stat {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid transparent;
  min-width: 82px;
}
.sw-stat span { font-size: var(--font-size-micro); text-transform: uppercase; letter-spacing: .05em; font-weight: 700; }
.sw-stat strong { font-size: var(--font-size-compact); font-weight: 800; }
.sw-stat.s-blue { background: rgba(37, 99, 235, 0.12); border-color: rgba(37, 99, 235, 0.28); color: #2563eb; }
.sw-stat.s-purple { background: rgba(124, 58, 237, 0.12); border-color: rgba(124, 58, 237, 0.28); color: #7c3aed; }
.sw-stat.s-green { background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.28); color: #059669; }
.sw-stat.s-amber { background: rgba(245, 158, 11, 0.14); border-color: rgba(245, 158, 11, 0.32); color: #d97706; }

/* Centered Circular Step Tracker - color always matches status: done / in progress / not started */
.sw-progress-track {
  display: flex;
  align-items: flex-start;
  /* Plain "center" makes the scrollable range start partway through the row
     once it overflows, so the first steps can never be scrolled back into
     view. "safe center" centers the row when it fits and falls back to the
     flex-start above when it doesn't, in browsers that support it. */
  justify-content: flex-start;
  justify-content: safe center;
  flex-wrap: nowrap;
  overflow-x: auto;
  width: 100%;
  padding: 12px 6px 4px;
  border-top: 1px solid rgba(37, 99, 235, 0.18);
}
.sw-progress-track.compact {
  align-items: center;
  padding: 10px 8px;
  border-top: 0;
}
.sw-track-item { display: flex; flex-direction: column; align-items: center; gap: 4px; flex: none; }
.sw-track-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 2px solid #64748b;
  background: radial-gradient(circle at 32% 28%, #e2e8f0, #94a3b8 75%);
  color: #fff;
  font-size: var(--font-size-micro);
  font-weight: 800;
  padding: 0;
  flex: none;
  box-shadow: 0 3px 6px rgba(71, 85, 105, 0.45), inset 0 1px 2px rgba(255, 255, 255, 0.6), inset 0 -2px 3px rgba(0, 0, 0, 0.15);
  transition: transform .15s, box-shadow .2s;
}
.sw-progress-track.compact .sw-track-dot {
  width: 24px;
  height: 24px;
  font-size: var(--font-size-micro);
}
.sw-track-dot:hover { transform: scale(1.18); }
.sw-track-dot.done {
  background: radial-gradient(circle at 32% 28%, #6ee7b7, #059669 75%);
  border-color: #047857;
  color: #fff;
  box-shadow: 0 3px 8px rgba(16, 185, 129, 0.45), inset 0 1px 2px rgba(255, 255, 255, 0.55), inset 0 -2px 3px rgba(0, 0, 0, 0.15);
}
.sw-track-dot.part {
  background: radial-gradient(circle at 32% 28%, #fcd34d, #d97706 75%);
  border-color: #b45309;
  color: #fff;
  box-shadow: 0 3px 8px rgba(245, 158, 11, 0.45), inset 0 1px 2px rgba(255, 255, 255, 0.55), inset 0 -2px 3px rgba(0, 0, 0, 0.15);
}
.sw-track-dot.active { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37, 99, 235, .3); transform: scale(1.15); }
.sw-track-label {
  max-width: 54px;
  font-size: var(--font-size-micro);
  font-weight: 600;
  color: var(--text-secondary, #667085);
  text-align: center;
  line-height: 1.15;
  overflow-wrap: anywhere;
}
.sw-track-line { width: 50px; height: 3px; margin-top: 13px; border-radius: 3px; flex: none; background: var(--border, #d7deea); }
.sw-progress-track.compact .sw-track-line { width: 14px; height: 2px; margin-top: 11px; }
.sw-track-line.done { background: linear-gradient(90deg, #10b981, #34d399); }

/* Colorful Summary Strip */
.sw-meta-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-bottom: 16px;
}
.sw-meta-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 14px;
  border-radius: 999px;
  font-size: var(--font-size-tiny);
  font-weight: 600;
  border: 1px solid transparent;
}
.sw-meta-chip.c-blue { background: rgba(37, 99, 235, 0.12); color: #2563eb; border-color: rgba(37, 99, 235, 0.25); }
.sw-meta-chip.c-green { background: rgba(16, 185, 129, 0.12); color: #059669; border-color: rgba(16, 185, 129, 0.25); }
.sw-meta-chip.c-purple { background: rgba(124, 58, 237, 0.12); color: #7c3aed; border-color: rgba(124, 58, 237, 0.25); }
.sw-meta-chip.c-amber { background: rgba(245, 158, 11, 0.14); color: #d97706; border-color: rgba(245, 158, 11, 0.30); }
.sw-meta-chip.right { margin-left: auto; }

/* Step Grid & Cards */
.sw-cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
  align-items: start;
}
.sw-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.sw-view-list { display: flex; flex-direction: column; gap: 12px; }

.sw-tile, .sw-card-head {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 13px 16px;
  text-align: left;
  border-radius: 13px;
  border: 1px solid var(--ln);
  border-left: 4px solid var(--step-tone, #2563eb);
  background: var(--card);
  transition: border-color .18s, box-shadow .18s, transform .12s, background .18s;
}
.sw-tile:hover, .sw-card-head:hover {
  border-color: var(--step-tone, #2563eb);
  background: color-mix(in srgb, var(--step-tone, #2563eb) 7%, var(--card));
  box-shadow: 0 6px 16px rgba(15, 28, 63, 0.08);
  transform: translateY(-1px);
}
.sw-tile.active {
  border-color: var(--step-tone, #2563eb);
  background: color-mix(in srgb, var(--step-tone, #2563eb) 12%, var(--card));
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--step-tone, #2563eb) 22%, transparent);
}
.sw-tile.done { border-left-color: var(--green); }

.sw-card-wrap {
  border: 1px solid var(--ln);
  border-radius: 13px;
  overflow: hidden;
  background: var(--card);
}
.sw-card-wrap .sw-card-head { border: 0; border-left: 4px solid var(--step-tone, #2563eb); border-radius: 0; }
.sw-card-wrap.open { border-color: var(--step-tone, #2563eb); }
.sw-card-wrap.open .sw-card-head {
  background: color-mix(in srgb, var(--step-tone, #2563eb) 12%, var(--card));
  border-bottom: 1px solid var(--ln);
}

.sw-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #2563eb;
  color: #fff;
  font-size: var(--font-size-tiny);
  font-weight: 800;
  flex: none;
}
.sw-num.done { background: linear-gradient(135deg, #10b981, #059669); }

.sw-icon-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 11px;
  border: 1px solid transparent;
  flex: none;
}

.sw-card-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
}
.sw-card-text b { font-size: var(--font-size-compact); font-weight: 700; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sw-card-text small { font-size: var(--font-size-micro); color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* Status Pill Badge */
.sw-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: var(--font-size-micro);
  font-weight: 700;
  white-space: nowrap;
  border: 1px solid color-mix(in srgb, var(--step-tone, #64748b) 35%, transparent);
  background: color-mix(in srgb, var(--step-tone, #64748b) 10%, transparent);
  color: var(--step-tone, var(--muted));
}
.sw-pill-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.sw-pill.done { color: #059669; border-color: rgba(16, 185, 129, 0.4); background: rgba(16, 185, 129, 0.14); }
.sw-pill.part { color: #d97706; border-color: rgba(245, 158, 11, 0.4); background: rgba(245, 158, 11, 0.14); }
.sw-pill.none { color: #64748b; border-color: rgba(100, 116, 139, 0.35); background: rgba(100, 116, 139, 0.12); }

.sw-chev { display: inline-flex; align-items: center; }

/* Form Body */
.sw-body { padding: 18px 22px; container: swbody / inline-size; }
.sw h4 { margin: 6px 0 12px; font-size: var(--font-size-compact); color: var(--ac); }
.sw section { margin-bottom: 20px; }
.sw-row + .sw-row { border-top: 1px dashed var(--ln); margin-top: 14px; padding-top: 14px; }
.sw-po-group { border: 1px solid var(--ln); border-radius: 10px; padding: 16px; margin-bottom: 14px; background: var(--card); }
.sw-po-badge {
  display: inline-block;
  margin-bottom: 12px;
  padding: 4px 12px;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--step-tone, #2563eb), var(--step-tone2, #6366f1));
  color: #fff;
  font-size: var(--font-size-micro);
  font-weight: 700;
}
.sw-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 16px 26px; margin: 0; }
.sw label { display: block; margin-bottom: 6px; font-size: var(--font-size-body-small); font-weight: 600; color: var(--text); }
.sw em { color: #e5484d; font-style: normal; }
.sw-lines { display: flex; flex-direction: column; gap: 16px; }
.sw-line { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px 22px; align-items: start; }
.sw .sw-total { display: flex; align-items: center; font-weight: 700; color: #059669; }
.sw .sw-input, .sw .sw-input input { background-color: var(--card) !important; }
.sw-input { width: 100%; box-sizing: border-box; height: 40px; padding: 0 12px; border: 1px solid var(--ln); border-radius: 8px; background: var(--card); color: inherit; font: inherit; font-size: var(--font-size-compact); }
.sw-input:focus { outline: none; border-color: var(--step-tone, var(--ac)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--step-tone, var(--ac)) 22%, transparent); }
.sw-attach { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.sw .sw-upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 14px;
  margin: 0;
  border: 1.5px dashed var(--step-tone, var(--ac));
  border-radius: 8px;
  background: color-mix(in srgb, var(--step-tone, var(--ac)) 8%, var(--card));
  color: var(--step-tone, var(--ac));
  font-size: var(--font-size-tiny);
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.sw .sw-upload-btn:hover { background: color-mix(in srgb, var(--step-tone, var(--ac)) 16%, var(--card)); }
.sw-file-chip { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; height: 34px; padding: 0 10px; border: 1px solid var(--ln); border-radius: 7px; background: var(--surface); font-size: var(--font-size-micro); }
.sw-file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 160px; }
.sw-file-action { display: inline-flex; align-items: center; color: var(--muted); padding: 2px; }
.sw-file-action:hover { color: var(--ac); }
.sw dt, .sw-muted { font-size: var(--font-size-micro); color: var(--muted); }
.sw dd { margin: 2px 0 0; font-size: var(--font-size-compact); overflow-wrap: anywhere; }
.sw .sw-link { display: inline-flex; align-items: center; gap: 5px; margin-top: 10px; padding: 0; color: var(--step-tone, var(--ac)); font-size: var(--font-size-tiny); font-weight: 600; }

/* Action Footer */
.sw-actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
.sw-submit {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--ln);
}
.sw-submit-left { flex: 1; }
.sw-submit p, .sw-dialog footer p { margin: 0; }
.sw .sw-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 22px;
  border-radius: 9px;
  background: var(--ac);
  border: 1px solid var(--ac);
  color: #fff;
  font-weight: 700;
  font-size: var(--font-size-compact);
  transition: transform .12s, filter .15s;
}
.sw .sw-btn.primary-grad {
  background: linear-gradient(135deg, #2563eb, #7c3aed);
  border: 0;
  box-shadow: 0 6px 16px rgba(37, 99, 235, 0.3);
}
.sw .sw-btn.done-btn {
  background: linear-gradient(135deg, #10b981, #059669);
  border: 0;
  box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
}
.sw .sw-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }
.sw .sw-btn.ghost { background: transparent; color: var(--ac); border-color: var(--ln); }
.sw-msg { color: var(--green); font-size: var(--font-size-tiny); font-weight: 600; }
.sw-msg.err { color: #e11d48; }

/* Vibrant Graphical Modal Dialog */
.sw.sw-back { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; box-sizing: border-box; padding: 16px; border-radius: 0; background: rgba(10, 18, 40, .62); backdrop-filter: blur(4px); }
.sw-dialog { display: flex; flex-direction: column; width: min(1060px, 100%); height: min(720px, calc(100vh - 32px)); max-height: 100%; overflow: hidden; border-radius: 16px; background: var(--card); border: 1px solid var(--ln); box-shadow: 0 32px 90px rgba(4, 12, 32, .5); }
.sw-dialog-progress { height: 5px; width: 100%; background: rgba(0, 0, 0, 0.08); overflow: hidden; }
.sw-dialog-progress span { display: block; height: 100%; transition: width .25s ease; }
.sw-dialog header { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 16px 22px; }
.sw-dialog-title { display: flex; align-items: center; gap: 14px; }
.sw-dialog-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.24);
  border: 2px solid rgba(255, 255, 255, 0.8);
  color: #fff;
  font-size: var(--font-size-heading);
  font-weight: 800;
}
.sw-dialog-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}
.sw-dialog-heading { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sw-dialog h3 { margin: 0; font-size: var(--font-size-nav-section); font-weight: 800; color: #fff; }
.sw-dialog header p { margin: 2px 0 0; font-size: var(--font-size-tiny); color: rgba(255, 255, 255, 0.9); }
.sw-dialog-pill {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: var(--font-size-micro);
  font-weight: 700;
  background: rgba(255, 255, 255, 0.22);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.45);
}
.sw-close-btn {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
}
.sw-close-btn:hover { background: rgba(255, 255, 255, 0.32); }
.sw-dialog-stepper {
  background: var(--card);
  border-bottom: 1px solid var(--ln);
  padding: 4px 14px;
}
.sw-dialog .sw-body { flex: 1; min-height: 0; overflow-y: auto; }
.sw-dialog-body {
  background: color-mix(in srgb, var(--step-tone, #2563eb) 5%, var(--surface));
  padding: 20px 22px;
}
.sw-dialog-body section {
  background: var(--card);
  border: 1px solid color-mix(in srgb, var(--step-tone, #2563eb) 22%, var(--ln));
  border-top: 3px solid var(--step-tone, #2563eb);
  border-radius: 12px;
  padding: 18px 20px;
  margin-bottom: 0;
  box-shadow: 0 4px 14px rgba(15, 28, 63, 0.06);
}
.sw-dialog-body .sw-po-group {
  border: 1px solid color-mix(in srgb, var(--step-tone, #2563eb) 25%, var(--ln));
  border-radius: 12px;
  padding: 18px;
}
.sw-dialog footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  padding: 13px 22px;
  border-top: 1px solid var(--ln);
  background: var(--card);
}
.sw-dialog-foot-left { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.sw-step-badge {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: var(--font-size-micro);
  font-weight: 800;
}

/* Responsive */
@container (max-width: 920px) {
  .sw-cols { grid-template-columns: minmax(0, 1fr); }
  .sw-meta-chip.right { margin-left: 0; }
}
@container (max-width: 640px) {
  .sw-card-text small, .sw-pill { display: none; }
}
@container swbody (max-width: 760px) { .sw-line { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container swbody (max-width: 340px) { .sw-line { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 600px) { .sw { padding: 10px; }, .sw-track-line { width: 20px; } }

[data-theme="dark"] .sw {
  --ln: rgba(148, 163, 184, 0.16);
}
[data-theme="dark"] .sw-hero,
[data-theme="dark"] .sw-dialog,
[data-theme="dark"] .sw-dialog-body section,
[data-theme="dark"] .sw-dialog-body .sw-po-group,
[data-theme="dark"] .sw-po-group,
[data-theme="dark"] .sw-card-wrap,
[data-theme="dark"] .sw-tile,
[data-theme="dark"] .sw-card-head {
  border-color: transparent;
}
[data-theme="dark"] .sw-dialog-body section {
  border-top: 3px solid var(--step-tone, #2563eb);
}
[data-theme="dark"] .sw-tile,
[data-theme="dark"] .sw-card-wrap .sw-card-head {
  border-left: 4px solid var(--step-tone, #2563eb);
}
`;