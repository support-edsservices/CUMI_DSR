'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, CheckCircle, Loader2, Pencil, Plus, RefreshCw, Save, Search, Trash2, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BASE_URL } from '@/data/ENUM';
import { MASTER_LABELS, MASTER_TYPES, type MasterEntry, type MasterType } from '@/data/masterData';
import PaymentRuleFields, { EMPTY_RULE, ruleBody, ruleFrom } from './PaymentRuleFields';

function isMasterType(value: string): value is MasterType {
  return MASTER_TYPES.includes(value as MasterType);
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  const data: unknown = await response.json().catch(() => null);
  if (data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string') {
    return data.detail;
  }
  return fallback;
}

export default function MasterEntryPage() {
  const params = useParams<{ master: string }>();
  const router = useRouter();
  const { user, isLoading: authLoading, fetchWithAuth } = useAuth();
  const masterType = isMasterType(params.master) ? params.master : null;
  const title = masterType ? MASTER_LABELS[masterType] : 'Master Data';
  const hasCode = masterType === 'vendors' || masterType === 'cha-agents';

  const [entries, setEntries] = useState<MasterEntry[]>([]);
  const [editingEntry, setEditingEntry] = useState<MasterEntry | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [rateInr, setRateInr] = useState('1');
  const [rule, setRule] = useState(EMPTY_RULE);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const canManage = ['manager', 'admin', 'superadmin'].includes(user?.role.toLowerCase() ?? '');

  const fetchEntries = useCallback(async () => {
    if (!masterType) return [];
    const response = await fetchWithAuth(`${BASE_URL}/api/masters/${masterType}`);
    if (!response.ok) throw new Error(await errorMessage(response, 'Could not load master entries.'));
    return (await response.json()) as MasterEntry[];
  }, [fetchWithAuth, masterType]);

  const loadEntries = useCallback(async () => {
    if (!masterType) return;
    setLoading(true);
    try {
      setEntries(await fetchEntries());
      setNotice(null);
    } catch (loadError) {
      setNotice({ type: 'error', text: loadError instanceof Error ? loadError.message : 'Could not load master entries.' });
    } finally {
      setLoading(false);
    }
  }, [fetchEntries, masterType]);

  useEffect(() => {
    setEditingEntry(null);
    setName('');
    setCode('');
    setRateInr('1');
    setRule(EMPTY_RULE);
    setSearchTerm('');
  }, [masterType]);

  useEffect(() => {
    if (authLoading) return;
    if (!canManage) {
      router.replace('/');
      return;
    }
    let active = true;
    (async () => {
      try {
        const loaded = await fetchEntries();
        if (active) {
          setEntries(loaded);
          setNotice(null);
        }
      } catch (loadError) {
        if (active) {
          setNotice({ type: 'error', text: loadError instanceof Error ? loadError.message : 'Could not load master entries.' });
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [authLoading, canManage, fetchEntries, router]);

  const activeEntries = useMemo(() => entries.filter((entry) => Boolean(entry.is_active)), [entries]);

  const filteredEntries = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return entries;
    return entries.filter((entry) => {
      const entryName = entry.name.toLowerCase();
      const entryCode = (entry.code ?? '').toLowerCase();
      const statusStr = entry.is_active ? 'active' : 'inactive';
      return entryName.includes(query) || entryCode.includes(query) || statusStr.includes(query);
    });
  }, [entries, searchTerm]);

  const saveEntry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!masterType || !name.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetchWithAuth(
        `${BASE_URL}/api/masters/${masterType}${editingEntry ? `/${editingEntry.id}` : ''}`,
        {
          method: editingEntry ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            ...(hasCode ? { code: code.trim() || null } : {}),
            ...(masterType === 'currencies' ? { rate_inr: name.trim().toUpperCase() === 'INR' ? 1 : Number(rateInr) || 1 } : {}),
            ...(masterType === 'payment-terms' ? ruleBody(rule) : {}),
          }),
        },
      );
      if (!response.ok) throw new Error(await errorMessage(response, `Could not ${editingEntry ? 'update' : 'save'} master entry.`));
      const savedName = name.trim();
      setName('');
      setCode('');
      setRateInr('1');
      setRule(EMPTY_RULE);
      setEditingEntry(null);
      setNotice({ type: 'success', text: `${title} entry ${editingEntry ? 'updated' : 'added'}: ${savedName}.` });
      await loadEntries();
    } catch (saveError) {
      setNotice({ type: 'error', text: saveError instanceof Error ? saveError.message : 'Could not save master entry.' });
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (entry: MasterEntry) => {
    setEditingEntry(entry);
    setName(entry.name);
    setCode(entry.code ?? '');
    setRateInr(entry.name.toUpperCase() === 'INR' ? '1' : String(entry.rate_inr ?? 1));
    setRule(ruleFrom(entry));
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditing = () => {
    setEditingEntry(null);
    setName('');
    setCode('');
    setRateInr('1');
    setRule(EMPTY_RULE);
  };

  const setEntryActive = async (entry: MasterEntry, active: boolean) => {
    if (
      !masterType ||
      !window.confirm(
        active
          ? `Reactivate "${entry.name}" for new entries?`
          : `Deactivate "${entry.name}"? It will no longer appear in entry dropdowns.`,
      )
    ) return;
    setActionId(entry.id);
    setNotice(null);
    try {
      const response = await fetchWithAuth(
        `${BASE_URL}/api/masters/${masterType}/${entry.id}${active ? '/activate' : '/deactivate'}`,
        { method: 'PATCH' },
      );
      if (!response.ok) throw new Error(await errorMessage(response, `Could not ${active ? 'reactivate' : 'deactivate'} this entry.`));
      setNotice({ type: 'success', text: `${entry.name} ${active ? 'reactivated' : 'deactivated'}.` });
      await loadEntries();
    } catch (actionError) {
      setNotice({ type: 'error', text: actionError instanceof Error ? actionError.message : 'Could not update this entry.' });
    } finally {
      setActionId(null);
    }
  };

  const deleteEntry = async (entry: MasterEntry) => {
    if (!masterType || !window.confirm(`Permanently delete "${entry.name}"?`)) return;
    setActionId(entry.id);
    setNotice(null);
    try {
      const response = await fetchWithAuth(`${BASE_URL}/api/masters/${masterType}/${entry.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(await errorMessage(response, 'Could not delete this entry.'));
      if (editingEntry?.id === entry.id) cancelEditing();
      setNotice({ type: 'success', text: `${entry.name} permanently deleted.` });
      await loadEntries();
    } catch (actionError) {
      setNotice({ type: 'error', text: actionError instanceof Error ? actionError.message : 'Could not delete this entry.' });
    } finally {
      setActionId(null);
    }
  };

  if (authLoading) return <p style={{ padding: '1rem', color: 'var(--text-muted)' }}>Loading…</p>;
  if (!canManage) return null;
  if (!masterType) return <p style={{ padding: '1rem', color: 'var(--text-muted)' }}>Unknown master category.</p>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem', padding: '0.25rem' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <Link href="/shipment-register/entry" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--accent-blue)', textDecoration: 'none', fontSize: 'var(--font-size-tiny)', marginBottom: 8 }}>
            <ArrowLeft size={14} /> New Entry
          </Link>
          <h1 style={{ fontSize: 'var(--font-size-section-heading)', fontWeight: 800, color: 'var(--text-primary)' }}>{title} Master</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-body-small)', marginTop: 4 }}>
            Manage reusable values for the Import Register entry and edit forms.
          </p>
        </div>
        <button type="button" onClick={() => void loadEntries()} disabled={loading} style={buttonStyle}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {MASTER_TYPES.map((type) => (
          <Link key={type} href={`/masters/${type}`} style={{
            padding: '0.4rem 0.75rem',
            borderRadius: 7,
            textDecoration: 'none',
            fontSize: 'var(--font-size-micro)',
            fontWeight: 600,
            border: '1px solid var(--border)',
            background: type === masterType ? 'var(--accent-blue)' : 'var(--bg-card)',
            color: type === masterType ? '#fff' : 'var(--text-secondary)',
          }}>
            {MASTER_LABELS[type]}
          </Link>
        ))}
      </div>

      {notice && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: '0.7rem 0.9rem', borderRadius: 8,
          border: `1px solid ${notice.type === 'error' ? 'rgba(239,68,68,0.35)' : 'rgba(16,185,129,0.35)'}`,
          background: notice.type === 'error' ? 'rgba(239,68,68,0.08)' : 'rgba(16,185,129,0.08)',
          color: notice.type === 'error' ? '#b91c1c' : '#047857', fontSize: 'var(--font-size-body-small)',
        }}>
          {notice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle size={16} />}
          <span>{notice.text}</span>
        </div>
      )}

      <form onSubmit={saveEntry} style={cardStyle}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'end' }}>
          {hasCode && (
            <div style={{ flex: '0 1 180px' }}>
              <label htmlFor="master-code-input" style={labelStyle}>
                {masterType === 'cha-agents' ? 'CHA Vendor Code' : 'Vendor Code'}
              </label>
              <input
                id="master-code-input"
                type="text"
                maxLength={30}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Optional vendor code"
                style={inputStyle}
              />
            </div>
          )}
          {masterType === 'payment-terms' && (
            <PaymentRuleFields rule={rule} onChange={(next, generated) => { setRule(next); setName(generated); }} />
          )}
          <div style={{ flex: '1 1 260px' }}>
            <label htmlFor="master-name-input" style={labelStyle}>
              {editingEntry ? `Edit ${title} Name` : `New ${title} Name`}
            </label>
            <input
              id="master-name-input"
              type="text"
              maxLength={masterType === 'currencies' ? 3 : 200}
              value={name}
              onChange={(e) => setName(masterType === 'currencies' ? e.target.value.toUpperCase() : e.target.value)}
              placeholder={masterType === 'payment-terms' ? 'Filled from your choices' : masterType === 'currencies' ? '3-letter code (e.g. USD)' : `Enter ${title.toLowerCase()} name`}
              style={inputStyle}
              required
              readOnly={masterType === 'payment-terms'}
            />
          </div>
          {masterType === 'currencies' && (
            <div style={{ flex: '0 1 180px' }}>
              <label htmlFor="master-rate-input" style={labelStyle}>
                Rate in INR (₹ per 1 unit)
              </label>
              <input
                id="master-rate-input"
                type="number"
                min="0.0001"
                step="0.0001"
                value={name.trim().toUpperCase() === 'INR' ? '1' : rateInr}
                disabled={name.trim().toUpperCase() === 'INR'}
                onChange={(e) => setRateInr(e.target.value)}
                placeholder="e.g. 85.00"
                style={inputStyle}
                required
              />
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" disabled={saving || !name.trim()} style={{
              ...buttonStyle,
              background: 'var(--accent-blue)',
              borderColor: 'var(--accent-blue)',
              color: '#fff',
              opacity: saving || !name.trim() ? 0.6 : 1,
            }}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : editingEntry ? <Save size={14} /> : <Plus size={14} />}
              {editingEntry ? 'Update' : 'Add'}
            </button>
            {editingEntry && (
              <button type="button" onClick={cancelEditing} style={buttonStyle}>
                <X size={14} /> Cancel
              </button>
            )}
          </div>
        </div>
      </form>

      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <span style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-secondary)', fontWeight: 600 }}>
            {activeEntries.length} active / {entries.length} total
          </span>
          <div style={{ position: 'relative', minWidth: 220, flex: '0 1 280px' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Search ${title.toLowerCase()}…`}
              style={{ ...inputStyle, paddingLeft: 30, height: 34, fontSize: 'var(--font-size-tiny)' }}
            />
          </div>
        </div>

        {loading ? (
          <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-body-small)', padding: '1rem 0' }}>Loading…</p>
        ) : filteredEntries.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-body-small)', padding: '1rem 0' }}>No entries found.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--font-size-body-small)' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                  {hasCode && <th style={thStyle}>Code</th>}
                  <th style={thStyle}>Name</th>
                  {masterType === 'currencies' && <th style={thStyle}>Rate (₹ INR)</th>}
                  <th style={thStyle}>Status</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry) => {
                  const busy = actionId === entry.id;
                  return (
                    <tr key={entry.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      {hasCode && <td style={tdStyle}>{entry.code || '—'}</td>}
                      <td style={{ ...tdStyle, fontWeight: 600, color: 'var(--text-primary)' }}>{entry.name}</td>
                      {masterType === 'currencies' && (
                        <td style={tdStyle}>₹ {entry.name.toUpperCase() === 'INR' ? '1' : (entry.rate_inr ?? 1)}</td>
                      )}
                      <td style={tdStyle}>
                        <span style={{
                          padding: '2px 8px', borderRadius: 999, fontSize: 'var(--font-size-micro)', fontWeight: 600,
                          background: entry.is_active ? 'rgba(16,185,129,0.12)' : 'rgba(148,163,184,0.18)',
                          color: entry.is_active ? '#047857' : 'var(--text-muted)',
                        }}>
                          {entry.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button type="button" disabled={busy} onClick={() => startEditing(entry)} style={smallBtnStyle}>
                            <Pencil size={13} /> Edit
                          </button>
                          <button type="button" disabled={busy} onClick={() => void setEntryActive(entry, !entry.is_active)} style={smallBtnStyle}>
                            {entry.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button type="button" disabled={busy} onClick={() => void deleteEntry(entry)} style={{ ...smallBtnStyle, color: '#dc2626', borderColor: 'rgba(220,38,38,0.3)' }}>
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const cardStyle: CSSProperties = {
  background: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  padding: '1rem',
};
const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: 'var(--font-size-micro)',
  fontWeight: 600,
  color: 'var(--text-secondary)',
  marginBottom: 6,
};
const inputStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  height: 38,
  padding: '0 10px',
  borderRadius: 7,
  border: '1px solid var(--border)',
  background: 'var(--bg-card)',
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-body-small)',
};
const buttonStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  height: 38,
  padding: '0 14px',
  borderRadius: 7,
  border: '1px solid var(--border)',
  background: 'var(--bg-card)',
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-tiny-plus)',
  fontWeight: 600,
  cursor: 'pointer',
};
const smallBtnStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '4px 9px',
  borderRadius: 6,
  border: '1px solid var(--border)',
  background: 'var(--bg-card)',
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-micro)',
  fontWeight: 600,
  cursor: 'pointer',
};
const thStyle: CSSProperties = { padding: '0.55rem 0.5rem', fontWeight: 600, fontSize: 'var(--font-size-micro)' };
const tdStyle: CSSProperties = { padding: '0.6rem 0.5rem', color: 'var(--text-secondary)' };