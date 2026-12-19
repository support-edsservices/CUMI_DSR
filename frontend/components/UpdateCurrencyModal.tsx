'use client';

import React, { useEffect, useState } from 'react';
import { Coins, Loader2, Plus, RotateCcw, Save, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCurrency, currencySymbol } from '@/context/CurrencyContext';
import { BASE_URL } from '@/data/ENUM';

interface UpdateCurrencyModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
  shipmentRates?: Record<string, string>;
  onApplyShipmentRates?: (rates: Record<string, string>) => void;
}

interface DraftRate {
  id?: number;
  name: string;
  rate: string;
  defaultRate: string;
}

export default function UpdateCurrencyModal({
  open,
  onClose,
  onSaved,
  shipmentRates,
  onApplyShipmentRates,
}: UpdateCurrencyModalProps) {
  const { fetchWithAuth } = useAuth();
  const { currencies, refreshCurrencies } = useCurrency();
  const isShipmentMode = Boolean(onApplyShipmentRates);

  const [rows, setRows] = useState<DraftRate[]>([]);
  const [newCode, setNewCode] = useState('');
  const [newRate, setNewRate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setNewCode('');
    setNewRate('');
    const list: DraftRate[] = currencies.map((c) => {
      const code = c.name.toUpperCase();
      const def = code === 'INR' ? '1' : String(c.rate_inr ?? 1);
      const current = isShipmentMode ? (shipmentRates?.[code] ?? def) : def;
      return { id: c.id || undefined, name: code, rate: current, defaultRate: def };
    });
    if (isShipmentMode && shipmentRates) {
      for (const [codeRaw, val] of Object.entries(shipmentRates)) {
        const code = codeRaw.toUpperCase();
        if (!list.some((r) => r.name === code)) {
          list.push({ name: code, rate: val, defaultRate: val });
        }
      }
    }
    setRows(list);
  }, [open, currencies, isShipmentMode, shipmentRates]);

  if (!open) return null;

  const addNewRow = () => {
    const code = newCode.trim().toUpperCase();
    const rateNum = Number(newRate);
    if (!/^[A-Z]{3}$/.test(code)) {
      setError('Enter a valid 3-letter currency code (e.g. USD, EUR).');
      return;
    }
    if (rows.some((r) => r.name === code)) {
      setError(`${code} is already in the list.`);
      return;
    }
    if (!(rateNum > 0)) {
      setError('Enter an INR rate greater than 0.');
      return;
    }
    setError('');
    setRows((prev) => [...prev, { name: code, rate: String(rateNum), defaultRate: String(rateNum) }]);
    setNewCode('');
    setNewRate('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (onApplyShipmentRates) {
      const nextRates: Record<string, string> = {};
      for (const r of rows) {
        if (r.name === 'INR') continue;
        const val = Number(r.rate);
        if (!(val > 0)) {
          setError(`Enter a valid INR rate (> 0) for ${r.name}.`);
          return;
        }
        nextRates[r.name] = String(r.rate).trim();
      }
      onApplyShipmentRates(nextRates);
      onClose();
      return;
    }

    const payload: { id?: number; name: string; rate_inr: number }[] = [];
    for (const r of rows) {
      const val = r.name === 'INR' ? 1 : Number(r.rate);
      if (!(val > 0)) {
        setError(`Enter a valid INR rate (> 0) for ${r.name}.`);
        return;
      }
      payload.push({ ...(r.id ? { id: r.id } : {}), name: r.name, rate_inr: val });
    }
    setSaving(true);
    try {
      const res = await fetchWithAuth(`${BASE_URL}/api/masters/currencies/rates`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rates: payload }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(typeof err?.detail === 'string' ? err.detail : 'Could not update currency rates.');
      }
      await refreshCurrencies();
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update currency rates.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isShipmentMode ? 'Shipment Currency Rates' : 'Update Currency Rates'}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        background: 'rgba(10, 18, 40, 0.62)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(580px, 100%)',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-card)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border)',
          borderRadius: 14,
          boxShadow: '0 24px 64px rgba(0,0,0,0.45)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1rem 1.25rem',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-secondary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Coins size={20} color="var(--accent-blue)" />
            <div>
              <h2 style={{ margin: 0, fontSize: 'var(--font-size-body)', fontWeight: 800 }}>
                {isShipmentMode ? 'Shipment Currency Rates (in ₹ INR)' : 'Update Currency Rates (in ₹ INR)'}
              </h2>
              <p style={{ margin: 0, fontSize: 'var(--font-size-micro)', color: 'var(--text-secondary)' }}>
                {isShipmentMode
                  ? 'Pre-filled with common defaults. Changes apply only to this shipment.'
                  : 'Enter the Indian Rupee (₹) equivalent for 1 unit of each currency'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'transparent',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: 6,
              cursor: 'pointer',
              color: 'var(--text-secondary)',
              display: 'flex',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '1rem 1.25rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {error && (
            <div
              role="alert"
              style={{
                padding: '0.6rem 0.85rem',
                borderRadius: 8,
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#ef4444',
                fontSize: 'var(--font-size-tiny)',
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '0.6rem 1rem', alignItems: 'center' }}>
            <span style={{ fontSize: 'var(--font-size-micro)', fontWeight: 700, color: 'var(--text-secondary)' }}>
              Currency
            </span>
            <span style={{ fontSize: 'var(--font-size-micro)', fontWeight: 700, color: 'var(--text-secondary)' }}>
              Equivalent in INR (₹ per 1 unit)
            </span>

            {rows.map((r, idx) => {
              const isOverridden = isShipmentMode && r.name !== 'INR' && r.rate !== r.defaultRate;
              return (
                <React.Fragment key={r.name}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '0.5rem 0.75rem',
                      borderRadius: 8,
                      background: 'var(--bg-secondary)',
                      fontWeight: 700,
                      fontSize: 'var(--font-size-body-small)',
                    }}
                  >
                    <span>
                      {r.name}{' '}
                      <span style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-micro)' }}>
                        ({currencySymbol(r.name).trim()})
                      </span>
                    </span>
                    {isShipmentMode && r.name !== 'INR' && (
                      <span style={{ fontSize: 'var(--font-size-micro)', fontWeight: 500, color: 'var(--text-secondary)' }}>
                        Default: ₹{r.defaultRate}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>₹</span>
                    <input
                      type="number"
                      min="0.0001"
                      step="0.0001"
                      disabled={r.name === 'INR' || saving}
                      value={r.rate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRows((prev) => prev.map((item, i) => (i === idx ? { ...item, rate: val } : item)));
                      }}
                      aria-label={`${r.name} rate in INR`}
                      style={{
                        width: '100%',
                        height: 36,
                        padding: '0 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--bg-card)',
                        color: 'var(--text-primary)',
                        fontFamily: 'inherit',
                        fontSize: 'var(--font-size-body-small)',
                      }}
                    />
                    {isOverridden && (
                      <button
                        type="button"
                        onClick={() =>
                          setRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, rate: item.defaultRate } : item)),
                          )
                        }
                        title={`Reset ${r.name} to default ₹${r.defaultRate}`}
                        style={{
                          background: 'transparent',
                          border: '1px solid var(--border)',
                          borderRadius: 6,
                          padding: 6,
                          cursor: 'pointer',
                          color: 'var(--text-secondary)',
                          display: 'flex',
                        }}
                      >
                        <RotateCcw size={14} />
                      </button>
                    )}
                  </div>
                </React.Fragment>
              );
            })}
          </div>

          <div
            style={{
              marginTop: '0.5rem',
              paddingTop: '0.75rem',
              borderTop: '1px dashed var(--border)',
              display: 'flex',
              gap: 8,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <input
              type="text"
              maxLength={3}
              placeholder="Code (e.g. AED)"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              style={{
                width: 120,
                height: 36,
                padding: '0 10px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--bg-card)',
                color: 'var(--text-primary)',
                fontFamily: 'inherit',
                fontSize: 'var(--font-size-body-small)',
              }}
            />
            <input
              type="number"
              min="0.0001"
              step="0.0001"
              placeholder="INR per 1 unit"
              value={newRate}
              onChange={(e) => setNewRate(e.target.value)}
              style={{
                flex: 1,
                minWidth: 130,
                height: 36,
                padding: '0 10px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--bg-card)',
                color: 'var(--text-primary)',
                fontFamily: 'inherit',
                fontSize: 'var(--font-size-body-small)',
              }}
            />
            <button
              type="button"
              onClick={addNewRow}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                height: 36,
                padding: '0 12px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontWeight: 700,
                fontSize: 'var(--font-size-tiny)',
                cursor: 'pointer',
              }}
            >
              <Plus size={14} /> Add
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            padding: '0.85rem 1.25rem',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg-secondary)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              fontWeight: 600,
              fontSize: 'var(--font-size-body-small)',
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '0.5rem 1.1rem',
              borderRadius: 8,
              border: 'none',
              background: 'var(--accent-blue)',
              color: '#fff',
              fontWeight: 700,
              fontSize: 'var(--font-size-body-small)',
              cursor: saving ? 'not-allowed' : 'pointer',
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            {isShipmentMode ? 'Apply to Shipment' : 'Save Rates'}
          </button>
        </div>
      </form>
    </div>
  );
}
