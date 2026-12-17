// File: frontend/app/shipment-register/ShipmentWizard.tsx
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, ChevronUp, ExternalLink, FileText, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import type { MasterEntry, MasterType } from '@/data/masterData';
import Tracker from './Tracker';
import { TABLES, type Field, type FormData, type Row, type Table } from './schema';

const API = `${BASE_URL}/api/register`;
const CHILD_TABLES = new Set(TABLES.map((x) => x.name).filter((n) => n !== 'Shipment' && n !== 'PurchaseOrder'));

const FIELD_MASTER_MAP: Partial<Record<string, MasterType>> = {
  Div: 'divisions',
  Supplier: 'suppliers',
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

export default function ShipmentWizard({ shipmentNo, readOnly = false }: { shipmentNo?: string; readOnly?: boolean }) {
  const { fetchWithAuth } = useAuth();
  const [data, setData] = useState<FormData>({});
  const [openList, setOpenList] = useState<number[]>([0]); // view mode: expanded sections
  const [active, setActive] = useState<number | null>(null); // entry mode: section shown in the dialog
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
    // load once per shipment
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipmentNo]);

  const rowsOf = (name: string): Row[] => (data[name]?.length ? data[name] : [{}]);
  const setValue = (name: string, i: number, key: string, value: string) => {
    if (key === 'ShipmentNo') setMessage({ text: '', error: false }); // clears the "enter the shipment no" warning
    setData((d) => {
      const rows = d[name]?.length ? [...d[name]] : [{}];
      rows[i] = { ...rows[i], [key]: value };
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
          style={{ height: 40, borderRadius: 7 }}
          onChange={(selected) => {
            onFieldChange(f.key, selected);
            const codeField = CODE_FIELD_FOR_MASTER[f.key];
            if (codeField) {
              const matched = entries.find((e) => e.name === selected);
              if (matched?.code) onFieldChange(codeField, matched.code);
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

  // one row of the form per line defined in schema.ts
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


  // the input fields of one section, shown in the entry dialog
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
        {table.name !== 'Shipment' && (
          <button type="button" className="sw-link" onClick={() => setData((d) => ({ ...d, [table.name]: [...rowsOf(table.name), {}] }))}>
            <Plus size={15} /> Add another {table.title}
          </button>
        )}
        </section>
      )}
    </>
  );

  const stateText = { done: 'Complete', part: 'Partially complete', none: 'Not started' };

  const ball = (s: number, onClick: () => void) => (
    <button type="button" className="sw-ball" onClick={onClick} aria-label={`${s + 1}. ${TABLES[s].title}`}>
      {progress(TABLES[s]) === 'done' ? <Check size={18} /> : s + 1}
    </button>
  );

  // view mode: expandable section
  const step = (s: number) => {
    const table = TABLES[s];
    const open = openList.includes(s);
    const state = progress(table);
    return (
      <div key={table.name} className={`sw-step ${state}`}>
        {ball(s, () => toggle(s))}
        <div className={`sw-panel${open ? ' open' : ''}`}>
          <button type="button" className="sw-head" aria-expanded={open} onClick={() => toggle(s)}>
            <b>{table.title}</b>
            <small>{stateText[state]}</small>
            {open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </button>
          {open && <div className="sw-body">{summary([table])}</div>}
        </div>
      </div>
    );
  };

  // entry mode: a box that opens the section in a dialog
  const tile = (s: number) => {
    const table = TABLES[s];
    const state = progress(table);
    return (
      <div key={table.name} className={`sw-step ${state}`}>
        {ball(s, () => setActive(s))}
        <div className={`sw-panel${active === s ? ' open' : ''}`}>
          <button type="button" className="sw-head" aria-haspopup="dialog" onClick={() => setActive(s)}>
            <b>{table.title}</b>
            <small>{stateText[state]}</small>
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
    );
  };

  const note = message.text && <p role={message.error ? 'alert' : 'status'} className={`sw-msg${message.error ? ' err' : ''}`}>{message.text}</p>;

  const dialog = () => {
    if (active === null) return null;
    const table = TABLES[active];
    return createPortal(
      <div className="sw sw-back" onClick={(e) => e.target === e.currentTarget && setActive(null)}>
        <style>{CSS}</style>
        <div className="sw-dialog" role="dialog" aria-modal="true" aria-label={table.title}>
          <header>
            <h3>{active + 1}. {table.title}</h3>
            <button type="button" aria-label="Close" onClick={() => setActive(null)}><X size={20} /></button>
          </header>
          {/* the key resets the scroll position when moving between sections */}
          <div key={table.name} className="sw-body">{fieldsFor(table)}</div>
          <footer>
            {note}
            <div className="sw-actions">
              {active > 0 && <button type="button" className="sw-btn ghost" onClick={() => setActive(active - 1)}><ArrowLeft size={16} /> Back</button>}
              {active < TABLES.length - 1 && <button type="button" className="sw-btn ghost" onClick={() => setActive(active + 1)}>Next <ArrowRight size={16} /></button>}
              <button type="button" className="sw-btn" onClick={() => setActive(null)}><Check size={16} /> Done</button>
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
          notes={[data.PurchaseOrder?.[0]?.CountryOfOrigin, data.Transport?.[0]?.ShipmentMode, data.Transport?.[0]?.PortOfDelivery, data.CHAAgent?.[0]?.CHAAgentName, data.GRNDocuments?.[0]?.GRNNumber]}
        />
      )}
      {readOnly ? (
        <div>
          <button type="button" className="sw-link" onClick={() => setOpenList(openList.length === TABLES.length ? [] : TABLES.map((_, i) => i))}>
            {openList.length === TABLES.length ? 'Shrink all' : 'Expand all'}
          </button>
          {TABLES.map((_, i) => step(i))}
        </div>
      ) : (
        <>
          {/* sections 1-7 on the left, 8-14 on the right */}
          <div className="sw-cols">
            {[0, 7].map((start) => (
              <div key={start} className="sw-col">
                {TABLES.slice(start, start + 7).map((_, i) => tile(start + i))}
              </div>
            ))}
          </div>
          <div className="sw-submit">
            {active === null && note}
            <button type="button" className="sw-btn" disabled={busy} onClick={save}>
              <Save size={16} /> {busy ? 'Saving…' : 'Save & Submit'}
            </button>
          </div>
          {dialog()}
        </>
      )}
    </div>
  );
}

const CSS = `
.sw{font-family:var(--font-family,inherit);--ac:var(--accent-blue,#1565e0);--ln:#b6c2d9;color:var(--text-primary,#0f1c3f);background:var(--bg-card,#fff);padding:20px;border-radius:12px}
.sw button{font:inherit;cursor:pointer;background:none;border:0;color:inherit}
.sw button:focus-visible{outline:2px solid var(--ac);outline-offset:2px}
.sw{container-type:inline-size}
.sw-step{display:grid;grid-template-columns:38px minmax(0,1fr);column-gap:14px;position:relative;padding-bottom:12px;scroll-margin-top:8px}
.sw-step::before{content:'';position:absolute;left:17px;top:46px;bottom:-8px;width:4px;border-radius:4px;background:var(--ln)}
.sw-step:last-of-type::before{display:none}
.sw-step.done::before{background:var(--accent-green,#10b981)}
.sw .sw-ball{position:sticky;top:8px;z-index:1;align-self:start;display:flex;align-items:center;justify-content:center;width:38px;height:38px;margin-top:8px;padding:0;border-radius:50%;border:3px solid var(--ln);background:var(--bg-card,#fff);font-weight:700;transition:box-shadow .2s}
.sw .done>.sw-ball{background:var(--accent-green,#10b981);border-color:var(--accent-green,#10b981);color:#fff}
.sw .part>.sw-ball{border-color:#f59e0b;color:#b45309}
.sw .sw-step:has(>.open)>.sw-ball{box-shadow:0 0 0 5px rgba(59,130,246,.22)}
.sw svg{flex:none}
.done .sw-head small{color:var(--accent-green,#087f5b)}.part .sw-head small{color:#b45309}
.sw-head small{font-size:var(--font-size-body-compact,12px);color:var(--text-secondary,#667085)}
.sw-panel{border:1px solid var(--ln);border-radius:10px;min-width:0}
.sw-panel.open{border-color:var(--ac)}
.sw .sw-head{border-radius:9px;display:flex;align-items:center;gap:16px;width:100%;padding:16px 22px;text-align:left;background:var(--bg-secondary,#f5f7fc)}
.sw .open>.sw-head{border-radius:9px 9px 0 0;background:rgba(59,130,246,.12);color:var(--ac)}
.sw-head b{flex:1;color:var(--text-primary,#0f1c3f)}
.sw-body{padding:18px 22px}
.sw h4{margin:6px 0 12px;font-size:var(--font-size-body,14px);color:var(--ac)}
.sw section{margin-bottom:20px}
.sw-row+.sw-row{border-top:1px dashed var(--ln);margin-top:14px;padding-top:14px}
.sw-po-group{border:1px solid var(--ln);border-radius:8px;padding:14px 16px;margin-bottom:14px;background:var(--bg-card,#fff)}
.sw-po-badge{display:inline-block;margin-bottom:10px;padding:3px 10px;border-radius:999px;background:rgba(59,130,246,.12);color:var(--ac);font-size:var(--font-size-body-compact,12px);font-weight:600}
.sw-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(220px,100%),1fr));gap:16px 26px;margin:0}
.sw label{display:block;margin-bottom:6px;font-size:var(--font-size-body,14px);font-weight:500}.sw em{color:#e5484d;font-style:normal}
.sw-lines{display:flex;flex-direction:column;gap:16px}
.sw-line{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px 26px;align-items:start}
.sw .sw-total{display:flex;align-items:center;font-weight:700}
.sw .sw-input,.sw .sw-input input{background-color:var(--bg-card,#fff)!important}
.sw-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:20px;align-items:start}
.sw-col{min-width:0}
@container (max-width:860px){.sw-cols{grid-template-columns:minmax(0,1fr)}}
.sw-body{container:swbody / inline-size}
@container swbody (max-width:760px){.sw-line{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container swbody (max-width:340px){.sw-line{grid-template-columns:minmax(0,1fr)}}
.sw-input{width:100%;box-sizing:border-box;height:40px;padding:0 12px;border:1px solid var(--ln);border-radius:7px;background:var(--bg-card,#fff);color:inherit;font:inherit;font-size:var(--font-size-body,14px)}
.sw-attach{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sw .sw-upload-btn{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 14px;margin:0;border:1px dashed var(--ac);border-radius:7px;background:var(--bg-card,#fff);color:var(--ac);font-size:var(--font-size-body-compact,13px);font-weight:600;cursor:pointer;white-space:nowrap}
.sw .sw-upload-btn:hover{background:rgba(59,130,246,.12)}
.sw-file-chip{display:inline-flex;align-items:center;gap:6px;max-width:100%;height:34px;padding:0 10px;border:1px solid var(--ln);border-radius:7px;background:var(--bg-secondary,#f5f7fc);font-size:var(--font-size-body-compact,12px)}
.sw-file-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:160px}
.sw-file-action{display:inline-flex;align-items:center;color:var(--text-secondary,#667085);padding:2px}
.sw-file-action:hover{color:var(--ac)}
.sw-input:focus{outline:2px solid var(--ac);border-color:transparent}
.sw dt,.sw-muted{font-size:var(--font-size-body-compact,12px);color:var(--text-secondary,#667085)}.sw dd{margin:2px 0 0;font-size:var(--font-size-body,14px);overflow-wrap:anywhere}
.sw .sw-link{display:inline-flex;align-items:center;gap:5px;margin-top:10px;padding:0;color:var(--ac);font-size:var(--font-size-body-compact,13px)}
.sw-actions{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end}
.sw-submit{display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:14px;padding-top:6px}
.sw-submit p,.sw-dialog footer p{margin:0}
.sw.sw-back{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:16px;border-radius:0;background:rgba(10,18,40,.55)}
.sw-dialog{display:flex;flex-direction:column;width:min(1040px,100%);max-height:100%;overflow:hidden;border-radius:14px;background:var(--bg-card,#fff);box-shadow:0 30px 80px rgba(4,12,32,.4)}
.sw-dialog header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 22px;border-bottom:1px solid var(--ln)}
.sw-dialog h3{margin:0;font-size:18px}
.sw-dialog .sw-body{flex:1;min-height:0;overflow-y:auto}
.sw-dialog footer{display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:14px;padding:12px 22px;border-top:1px solid var(--ln)}
.sw .sw-btn{display:inline-flex;align-items:center;gap:8px;padding:10px 22px;border-radius:7px;background:var(--ac);border:1px solid var(--ac);color:#fff;font-weight:600}
.sw .sw-btn.ghost{background:transparent;color:var(--ac)}
.sw-msg{color:var(--accent-green,#087f5b)}.sw-msg.err{color:var(--accent-red,#d92d20)}
@container (max-width:720px){.sw-step{grid-template-columns:30px minmax(0,1fr);column-gap:8px}.sw .sw-ball{width:30px;height:30px}.sw-step::before{left:13px;top:38px}.sw-head small{display:none}.sw .sw-head{padding:12px;gap:8px}.sw-body{padding:12px}}
@media(max-width:600px){.sw{padding:8px}}
`;