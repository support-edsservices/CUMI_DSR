'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import {
  ArrowLeft,
  Save,
  X,
  UploadCloud,
  FileText,
  CheckCircle2,
  Building2,
  Receipt,
  Navigation,
  ShieldCheck,
  CreditCard,
  Calendar,
  Download,
  Search,
  Eye,
  Table as TableIcon,
  Plus,
  Pencil,
  Trash2,
  Paperclip,
  AlertTriangle,
  RotateCcw,
  CircleX,
} from 'lucide-react';

import {
  Shipment,
  ShipmentDocument,
  ShipmentMode,
  PaymentType,
  PaymentStatus,
  DocumentStatus,
  MaterialStatus,
  PAYMENT_STATUSES,
} from '@/types/shipment';
import {
  formatDMY,
  formatEtdEta,
  getDaysUntilDue,
  getDocumentRemark,
  getDefaultPoDateRange,
  hasPoDate,
  getModeLabel,
  getPaymentBaseISO,
  getPaymentDueDate,
  getPaymentTermDateBasis,
  getPaymentTermsLabel,
  getPaymentPeriod,
  nextShipmentId,
  poDateMatchesRange,
  toISODate,
} from '@/data/shipmentData';
import { useShipments } from '@/hooks/useShipments';
import type { ShipmentDocumentType, ShipmentImportResult } from '@/hooks/useShipments';
import { useAuth } from '@/context/AuthContext';
import { MASTER_LABELS as _NEW_MASTER_LABELS, MASTER_PATHS as _NEW_MASTER_PATHS, MASTER_TYPES as _NEW_MASTER_TYPES, type MasterEntry } from '@/data/masterData';
type MasterType = string;
const MASTER_TYPES: readonly string[] = _NEW_MASTER_TYPES;
const MASTER_LABELS: Record<string, string> = _NEW_MASTER_LABELS;
const MASTER_PATHS: Record<string, string> = _NEW_MASTER_PATHS;
import { getFinancialYearRange } from '@/data/financialYear';
import { BASE_URL } from '@/data/ENUM';
import SearchableSelect, { type SearchableSelectOption } from '@/components/SearchableSelect';
import {
  buildShipmentImportRecord,
  parseShipmentExcel,
  shipmentImportRowIssues,
  type ShipmentExcelPreview,
} from '@/utils/shipmentExcelImport';

const emptyForm = {
  materialId: 'IC',
  supplier: '',
  poNo: '',
  poDate: '',
  poDocName: '',
  material: '',
  invoiceNo: '',
  invoiceDate: '',
  proformaInvoiceNo: '',
  proformaInvoiceDate: '',
  invoiceDocName: '',
  portOfLoading: '',
  portOfLanding: '',
  blNo: '',
  blDate: '',
  blDocName: '',
  mawb: '',
  mawbDocName: '',
  hawb: '',
  hawbDocName: '',
  cha: '',
  documentStatus: 'Not Provided' as DocumentStatus,
  modeOfShipment: '' as ShipmentMode,
  boeNo: '',
  boeDate: '',
  boeDocName: '',
  country: '',
  paymentType: 'Others' as PaymentType,
  paymentTermChoice: '',
  bankReferenceNo: '',
  paymentStatus: 'NOT PAID' as PaymentStatus,
  materialStatus: 'In Transit' as MaterialStatus,
  warehouseName: '',
  arrivedDate: '',
  etd: '',
  eta: '',
  link: '',
  leadTime: '45',
};
type FormState = typeof emptyForm;
type DocumentField = 'poDocName' | 'invoiceDocName' | 'blDocName' | 'mawbDocName' | 'hawbDocName' | 'boeDocName';
type DocumentNumberField = 'poNo' | 'invoiceNo' | 'proformaInvoiceNo' | 'blNo' | 'boeNo';
type DocumentDateField = 'poDate' | 'invoiceDate' | 'proformaInvoiceDate' | 'blDate' | 'boeDate';
type DocumentCounts = Record<Exclude<DocumentNumberField, 'proformaInvoiceNo'>, number>;

const DEFAULT_DOCUMENT_COUNTS: DocumentCounts = {
  poNo: 1,
  invoiceNo: 1,
  blNo: 0,
  boeNo: 0,
};
const HISTORY_PAGE_SIZE = 10;

function splitDocumentValues(value: string, count: number): string[] {
  const values = value ? value.split('_') : [];
  return Array.from({ length: count }, (_, index) => values[index] ?? '');
}

function hasProformaInvoiceTerm(value: string): boolean {
  return /\b(?:pro\s*forma|per\s*forma)\s+invoice\b/i.test(value);
}

function joinDocumentValues(values: string[]): string {
  return values.every((value) => !value.trim()) ? '' : values.join('_');
}

function documentCountFromValue(value: string, minimum: number): number {
  const values = value.split('_').filter((part) => part.trim());
  if (values.every((part) => ['BL-PENDING', 'BOE-PENDING'].includes(part.toUpperCase()))) return minimum;
  return Math.max(minimum, values.length);
}

const DOCUMENT_UPLOADS: { field: DocumentField; type: ShipmentDocumentType }[] = [
  { field: 'poDocName', type: 'PO' },
  { field: 'invoiceDocName', type: 'INVOICE' },
  { field: 'blDocName', type: 'BL' },
  { field: 'mawbDocName', type: 'MAWB' },
  { field: 'hawbDocName', type: 'HAWB' },
  { field: 'boeDocName', type: 'BOE' },
];

function shipmentToForm(s: Shipment & { mawbDocument?: ShipmentDocument; hawbDocument?: ShipmentDocument }): FormState {
  const savedPaymentTerms = s.paymentTerms ?? getPaymentTermsLabel(s);

  return {
    materialId: s.materialId ?? 'IC',
    supplier: s.supplier,
    poNo: s.poNo,
    poDate: s.poDate ?? '',
    poDocName: s.poDocument?.name ?? '',
    material: s.material,
    invoiceNo: s.invoiceNo,
    invoiceDate: s.invoiceDate,
    proformaInvoiceNo: s.proformaInvoiceNo ?? '',
    proformaInvoiceDate: s.proformaInvoiceDate ?? '',
    invoiceDocName: s.invoiceDocument?.name ?? '',
    portOfLoading: s.portOfLoading,
    portOfLanding: s.portOfLanding ?? '',
    blNo: s.blNo,
    blDate: s.blDate,
    blDocName: s.blDocument?.name ?? '',
    mawb: s.mawb,
    mawbDocName: s.mawbDocument?.name ?? '',
    hawb: s.hawb,
    hawbDocName: s.hawbDocument?.name ?? '',
    cha: s.cha,
    documentStatus: s.documentStatus,
    modeOfShipment: s.modeOfShipment,
    boeNo: s.boeNo,
    boeDate: s.boeDate,
    boeDocName: s.boeDocument?.name ?? '',
    country: s.country,
    paymentType: s.paymentType,
    paymentTermChoice: savedPaymentTerms,
    bankReferenceNo: s.bankReferenceNo,
    paymentStatus: s.paymentStatus,
    materialStatus: s.materialStatus,
    warehouseName: s.warehouseName ?? '',
    arrivedDate: s.arrivedDate ?? '',
    etd: s.etd,
    eta: s.eta,
    link: s.docsFolderPath ?? '',
    leadTime: String(s.leadTime),
  };
}

function formToShipment(
  f: FormState,
  id: string,
  createdAt: string,
  prev?: Shipment & { mawbDocument?: ShipmentDocument; hawbDocument?: ShipmentDocument },
  paymentTerm?: MasterEntry,
): Shipment & { mawbDocument?: ShipmentDocument; hawbDocument?: ShipmentDocument } {
  const doc = (name: string, existing?: ShipmentDocument): ShipmentDocument | undefined =>
    !name ? undefined : existing && existing.name === name ? existing : { name, url: '#', type: 'pdf' };

  const paymentTerms = f.paymentTermChoice;

  return {
    id,
    materialId: f.materialId || 'IC',
    supplier: f.supplier.trim(),
    poNo: f.poNo.trim(),
    poDate: f.poDate || undefined,
    poDocument: doc(f.poDocName, prev?.poDocument),
    material: f.material.trim() || 'Industrial Components',
    invoiceNo: f.invoiceNo.trim(),
    invoiceDate: f.invoiceDate,
    proformaInvoiceNo: f.proformaInvoiceNo.trim(),
    proformaInvoiceDate: f.proformaInvoiceDate,
    invoiceDocument: doc(f.invoiceDocName, prev?.invoiceDocument),
    portOfLoading: f.portOfLoading.trim(),
    portOfLanding: f.portOfLanding.trim() || undefined,
    blNo: f.blNo.trim() || 'BL-PENDING',
    blDate: f.blDate,
    blDocument: doc(f.blDocName, prev?.blDocument),
    mawb: f.mawb.trim(),
    mawbDocument: doc(f.mawbDocName, prev?.mawbDocument),
    hawb: f.hawb.trim(),
    hawbDocument: doc(f.hawbDocName, prev?.hawbDocument),
    cha: f.cha.trim(),
    documentStatus: f.documentStatus,
    modeOfShipment: f.modeOfShipment,
    boeNo: f.boeNo.trim() || 'BOE-PENDING',
    boeDate: f.boeDate,
    boeDocument: doc(f.boeDocName, prev?.boeDocument),
    country: f.country.trim(),
    paymentType: f.paymentType,
    creditDays: paymentTerm?.credit_days ?? null,
    creditDaysFrom: paymentTerm?.credit_basis ? creditBasisLabel(paymentTerm.credit_basis) : null,
    paymentStatus: f.paymentStatus,
    paymentTerms,
    bankReferenceNo: f.bankReferenceNo.trim(),
    materialStatus: f.materialStatus,
    warehouseName: f.warehouseName.trim() || undefined,
    arrivedDate: f.materialStatus === 'Arrived' ? f.arrivedDate : undefined,
    etd: f.etd,
    eta: f.eta,
    link: f.link.trim(),
    leadTime: parseInt(f.leadTime, 10) || 45,
    createdAt,
  };
}

function validate(
  _f: FormState,
  _activeModeNames: readonly string[],
  _documentCounts: DocumentCounts,
  _proformaRequired: boolean,
): Record<string, string> {
  return {};
}

export default function ShipmentEntryAndHistoryPage() {
  const { shipments, ready, error, addShipment, importShipments, updateShipment, deleteShipment, uploadAttachment } = useShipments();
  const { fetchWithAuth } = useAuth();

  const [activeTab, setActiveTab] = useState<'entry' | 'history'>('entry');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [masterOptions, setMasterOptions] = useState<Partial<Record<MasterType, MasterEntry[]>>>({});
  const [masterDataError, setMasterDataError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<ShipmentExcelPreview | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<string | null>(null);
  const [importReport, setImportReport] = useState<{
    imported: number;
    skipped: number;
    mastersCreated: Partial<Record<MasterType, number>>;
    failures: { rowNumber: number; message: string }[];
  } | null>(null);
  const importFileInput = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState<FormState>(emptyForm);
  const [documentCounts, setDocumentCounts] = useState<DocumentCounts>(DEFAULT_DOCUMENT_COUNTS);
  const [pendingFiles, setPendingFiles] = useState<Partial<Record<DocumentField, File>>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewShipment, setPreviewShipment] = useState<Shipment | null>(null);
  const [showSaveConfirm, setShowSaveConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Shipment | null>(null);

  // History global filters
  const [searchTerm, setSearchTerm] = useState('');
  const [shNoSearch, setShNoSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all');
  const [filterPayment, setFilterPayment] = useState('all');
  const [filterDocStatus, setFilterDocStatus] = useState('all');
  const [filterMaterialStatus, setFilterMaterialStatus] = useState('all');
  const [showShipmentsWithoutPoDate, setShowShipmentsWithoutPoDate] = useState(false);
  const [historyPoDateRange, setHistoryPoDateRange] = useState(() => getDefaultPoDateRange('year'));
  const [historyPage, setHistoryPage] = useState(0);
  const financialYear = useMemo(() => getFinancialYearRange(), []);

  // Excel-style Table Column Header Filters
  const [colFilterSupplier, setColFilterSupplier] = useState('');
  const [colFilterInvoice, setColFilterInvoice] = useState('');
  const [colFilterMaterial, setColFilterMaterial] = useState('');
  const [colFilterBL, setColFilterBL] = useState('');
  const [colFilterBoe, setColFilterBoe] = useState('');
  const [colFilterPayment, setColFilterPayment] = useState('');
  const [colFilterMaterialStatus, setColFilterMaterialStatus] = useState('');

  const selectedShipment = useMemo(
    () => previewShipment ?? (shipments.find((s) => s.id === selectedId) ?? null),
    [shipments, selectedId, previewShipment]
  );
  const existingShipmentIds = useMemo(
    () => new Set(shipments.map((shipment) => shipment.id.trim().toLocaleLowerCase())),
    [shipments],
  );

  const activeMasterNames = (masterType: MasterType) =>
    (masterOptions[masterType] ?? []).filter((entry) => Boolean(entry.is_active));
  const masterSelectOptions = (masterType: MasterType): SearchableSelectOption[] =>
    activeMasterNames(masterType).map((entry) => ({ value: entry.name, label: entry.name }));
  const selectedPaymentTerm = activeMasterNames('payment-terms')
    .find((entry) => entry.name === formData.paymentTermChoice);
  const proformaRequired = selectedPaymentTerm?.credit_basis === 'PROFORMA_INVOICE_DATE'
    || hasProformaInvoiceTerm(formData.paymentTermChoice);
  const errors = useMemo(
    () => (showErrors ? validate(formData, activeMasterNames('modes').map((entry) => entry.name), documentCounts, proformaRequired) : {}),
    [showErrors, formData, masterOptions, documentCounts, proformaRequired],
  );
  const errorCount = Object.keys(errors).length;

  useEffect(() => {
    let active = true;
    const loadMasterOptions = async () => {
      try {
        const responses = await Promise.all(
          MASTER_TYPES.map(async (masterType) => {
            const response = await fetchWithAuth(`${BASE_URL}/api/masters/${masterType}`);
            if (!response.ok) throw new Error(`Could not load ${MASTER_LABELS[masterType]} master data.`);
            return [masterType, await response.json() as MasterEntry[]] as const;
          })
        );
        if (active) {
          setMasterOptions(Object.fromEntries(responses) as Record<MasterType, MasterEntry[]>);
          setMasterDataError(null);
        }
      } catch (loadError) {
        if (active) setMasterDataError(loadError instanceof Error ? loadError.message : 'Could not load master data.');
      }
    };
    void loadMasterOptions();
    return () => { active = false; };
  }, [fetchWithAuth]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'history') {
      setActiveTab('history');
    }
  }, []);

  useEffect(() => {
    if (!selectedShipment && !deleteTarget && !showSaveConfirm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deleteTarget) setDeleteTarget(null);
      else if (showSaveConfirm) setShowSaveConfirm(false);
      else {
        setSelectedId(null);
        setPreviewShipment(null);
      }
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [selectedShipment, deleteTarget, showSaveConfirm]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const normalizeMasterName = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

  const ensureMasterEntries = async (masterType: MasterType, names: string[]) => {
    const currentEntries = masterOptions[masterType] ?? [];
    const entries = new Map<string, MasterEntry>();
    currentEntries.forEach((entry) => entries.set(normalizeMasterName(entry.name), entry));
    const uniqueNames = new Map<string, string>();
    names.map((name) => name.trim()).filter(Boolean).forEach((name) => {
      const key = normalizeMasterName(name);
      if (!entries.has(key) && !uniqueNames.has(key)) uniqueNames.set(key, name);
    });

    const failures = new Map<string, string>();
    const created: MasterEntry[] = [];
    const valuesToCreate = Array.from(uniqueNames.entries());
    let nextIndex = 0;
    const worker = async () => {
      while (nextIndex < valuesToCreate.length) {
        const [key, name] = valuesToCreate[nextIndex];
        nextIndex += 1;
        try {
          const response = await fetchWithAuth(`${BASE_URL}/api/masters/${masterType}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name,
              ...(masterType === 'payment-terms'
                ? { paymentType: 'OTHER', needsReview: true }
                : {}),
            }),
          });
          if (!response.ok) {
            const payload: unknown = await response.json().catch(() => null);
            const detail = payload && typeof payload === 'object' && 'detail' in payload
              && typeof payload.detail === 'string'
              ? payload.detail
              : `Could not add ${MASTER_LABELS[masterType]} entry "${name}".`;
            failures.set(key, detail);
            continue;
          }
          const payload: unknown = await response.json();
          if (!payload || typeof payload !== 'object' || !('id' in payload) || !('name' in payload)) {
            failures.set(key, `The ${MASTER_LABELS[masterType]} API returned an invalid response for "${name}".`);
            continue;
          }
          const entry = {
            id: Number(payload.id),
            name: String(payload.name),
            is_active: true,
            ...(masterType === 'payment-terms'
              ? {
                payment_type: 'OTHER',
                credit_days: null,
                credit_basis: null,
                needs_review: true,
              }
              : {}),
          };
          if (!Number.isInteger(entry.id) || !entry.name.trim()) {
            failures.set(key, `The ${MASTER_LABELS[masterType]} API returned an invalid response for "${name}".`);
            continue;
          }
          entries.set(key, entry);
          created.push(entry);
        } catch (requestError) {
          failures.set(
            key,
            requestError instanceof Error ? requestError.message : `Could not add "${name}" to ${MASTER_LABELS[masterType]}.`,
          );
        }
      }
    };

    const concurrency = masterType === 'suppliers' ? 1 : 4;
    await Promise.all(Array.from(
      { length: Math.min(concurrency, valuesToCreate.length) },
      () => worker(),
    ));
    if (created.length) {
      setMasterOptions((current) => ({
        ...current,
        [masterType]: [...(current[masterType] ?? []), ...created],
      }));
    }
    return { entries, failures, createdCount: created.length };
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setImportError(null);
    setImportReport(null);
    setImportPreview(null);
    setImportFileName(file?.name ?? '');
    if (!file) return;
    try {
      const preview = parseShipmentExcel(await file.arrayBuffer());
      setImportPreview(preview);
      if (preview.missingRequiredColumns.length) {
        setImportError(`Required Excel columns not found: ${preview.missingRequiredColumns.join(', ')}.`);
      }
    } catch (parseError) {
      setImportError(parseError instanceof Error ? parseError.message : 'Could not read the selected Excel workbook.');
    }
  };

  const handleImportShipments = async () => {
    if (!importPreview || importPreview.missingRequiredColumns.length || !importPreview.rows.length) return;
    setImportError(null);
    setImportReport(null);
    setImportProgress('Adding missing lookup values to their master lists…');

    const existingRows = importPreview.rows.filter((row) => (
      existingShipmentIds.has(row.shipmentId.trim().toLocaleLowerCase())
    ));
    const rowsToProcess = importPreview.rows.filter((row) => (
      !existingShipmentIds.has(row.shipmentId.trim().toLocaleLowerCase())
    ));
    const failures = rowsToProcess.flatMap((row) => (
      shipmentImportRowIssues(row).map((message) => ({ rowNumber: row.rowNumber, message }))
    ));
    const rowsToImport = rowsToProcess.filter((row) => shipmentImportRowIssues(row).length === 0);

    try {
      const [
        supplierMasters,
        materialMasters,
        portMasters,
        chaMasters,
        modeMasters,
        countryMasters,
        paymentTermMasters,
        warehouseMasters,
      ] = await Promise.all([
        ensureMasterEntries('suppliers', rowsToProcess.map((row) => row.fields.supplier ?? '')),
        ensureMasterEntries('materials', rowsToProcess.map((row) => row.fields.material ?? '')),
        ensureMasterEntries('ports', rowsToProcess.flatMap((row) => [
          row.fields.portOfLoading ?? '',
          row.fields.portOfLanding ?? '',
        ])),
        ensureMasterEntries('chas', rowsToProcess.map((row) => row.fields.cha ?? '')),
        ensureMasterEntries('modes', rowsToProcess.map((row) => row.fields.modeOfShipment ?? '')),
        ensureMasterEntries('countries', rowsToProcess.map((row) => row.fields.country ?? '')),
        ensureMasterEntries('payment-terms', rowsToProcess.map((row) => row.fields.paymentTerms ?? '')),
        ensureMasterEntries('warehouses', rowsToProcess.map((row) => row.fields.warehouseName ?? '')),
      ]);
      const importMasters = {
        ...masterOptions,
        suppliers: Array.from(supplierMasters.entries.values()),
        materials: Array.from(materialMasters.entries.values()),
        ports: Array.from(portMasters.entries.values()),
        chas: Array.from(chaMasters.entries.values()),
        modes: Array.from(modeMasters.entries.values()),
        countries: Array.from(countryMasters.entries.values()),
        'payment-terms': Array.from(paymentTermMasters.entries.values()),
        warehouses: Array.from(warehouseMasters.entries.values()),
      };
      const seenShipmentIds = new Set<string>();
      const payloadRows: { rowNumber: number; shipmentId: string; shipment: Shipment }[] = [];
      for (const row of rowsToImport) {
        const shipmentIdKey = row.shipmentId.trim().toLocaleLowerCase();
        if (seenShipmentIds.has(shipmentIdKey)) {
          failures.push({ rowNumber: row.rowNumber, message: `Duplicate SH. No "${row.shipmentId}" in this workbook.` });
          continue;
        }
        seenShipmentIds.add(shipmentIdKey);

        const supplierError = supplierMasters.failures.get(normalizeMasterName(row.fields.supplier ?? ''));
        const materialError = row.fields.material?.trim()
          ? materialMasters.failures.get(normalizeMasterName(row.fields.material))
          : undefined;
        if (supplierError || materialError) {
          failures.push({
            rowNumber: row.rowNumber,
            message: [supplierError, materialError].filter(Boolean).join(' '),
          });
          continue;
        }
        try {
          payloadRows.push({
            rowNumber: row.rowNumber,
            shipmentId: row.shipmentId,
            shipment: buildShipmentImportRecord(row, importMasters),
          });
        } catch (rowError) {
          failures.push({
            rowNumber: row.rowNumber,
            message: rowError instanceof Error ? rowError.message : 'Invalid shipment data.',
          });
        }
      }

      const importedResults: ShipmentImportResult[] = [];
      let batchFailureMessage: string | null = null;
      const batchSize = 25;
      for (let offset = 0; offset < payloadRows.length; offset += batchSize) {
        const batch = payloadRows.slice(offset, offset + batchSize);
        setImportProgress(`Importing shipment rows ${offset + 1}–${offset + batch.length} of ${payloadRows.length}…`);
        try {
          const batchResults = await importShipments(batch, importPreview.fiscalYearCode);
          importedResults.push(...batchResults);
          batchResults.forEach((result) => {
            if (result.error) failures.push({ rowNumber: result.rowNumber, message: result.error });
          });
        } catch (batchError) {
          batchFailureMessage = batchError instanceof Error ? batchError.message : 'Shipment import request failed.';
          payloadRows.slice(offset).forEach((row) => {
            failures.push({
              rowNumber: row.rowNumber,
              message: `Import request failed; check whether SH. No "${row.shipmentId}" was saved before retrying. ${batchFailureMessage}`,
            });
          });
          break;
        }
      }

      const imported = importedResults.filter((result) => result.shipment).length;
      setImportReport({
        imported,
        skipped: existingRows.length + importedResults.filter((result) => result.skipped).length,
        mastersCreated: {
          suppliers: supplierMasters.createdCount,
          materials: materialMasters.createdCount,
          ports: portMasters.createdCount,
          chas: chaMasters.createdCount,
          modes: modeMasters.createdCount,
          countries: countryMasters.createdCount,
          'payment-terms': paymentTermMasters.createdCount,
          warehouses: warehouseMasters.createdCount,
        },
        failures: failures.sort((a, b) => a.rowNumber - b.rowNumber),
      });
      if (batchFailureMessage) setImportError(batchFailureMessage);
      showToast(`Imported ${imported} shipment${imported === 1 ? '' : 's'}; ${failures.length} row${failures.length === 1 ? '' : 's'} need attention.`);
    } catch (runError) {
      setImportError(runError instanceof Error ? runError.message : 'Shipment import failed.');
    } finally {
      setImportProgress(null);
    }
  };

  const setField = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const updateDocumentValue = (field: DocumentNumberField | DocumentDateField, index: number, value: string) => {
    if (field.endsWith('No') && value.includes('_')) {
      showToast('Enter one document number per field; underscores separate saved rows.');
      return;
    }
    const countField: keyof DocumentCounts = field.endsWith('No')
      ? field === 'proformaInvoiceNo' ? 'invoiceNo' : field as keyof DocumentCounts
      : ({
      poDate: 'poNo',
      invoiceDate: 'invoiceNo',
      proformaInvoiceDate: 'invoiceNo',
      blDate: 'blNo',
      boeDate: 'boeNo',
    } as const)[field as DocumentDateField];

    setFormData((current) => {
      const raw = current[field];
      const base = (field === 'blNo' && raw === 'BL-PENDING') || (field === 'boeNo' && raw === 'BOE-PENDING') ? '' : raw;
      const values = splitDocumentValues(base, documentCounts[countField]);
      values[index] = value;
      const newJoinedValue = joinDocumentValues(values);

      return { ...current, [field]: newJoinedValue };
    });
  };

  const changeDocumentCount = (field: keyof DocumentCounts, requestedCount: number) => {
    const minimum = 0;
    const count = Math.max(minimum, Math.min(255, Math.floor(requestedCount)));
    setDocumentCounts((current) => ({ ...current, [field]: count }));
    setFormData((current) => {
      const resize = (value: string) => joinDocumentValues(splitDocumentValues(value, count));
      switch (field) {
        case 'poNo':
          return { ...current, poNo: resize(current.poNo), poDate: resize(current.poDate) };
        case 'invoiceNo':
          return {
            ...current,
            invoiceNo: resize(current.invoiceNo),
            invoiceDate: resize(current.invoiceDate),
            proformaInvoiceNo: resize(current.proformaInvoiceNo),
            proformaInvoiceDate: resize(current.proformaInvoiceDate),
          };
        case 'blNo':
          return {
            ...current,
            blNo: resize(current.blNo === 'BL-PENDING' ? '' : current.blNo),
            blDate: resize(current.blDate),
          };
        case 'boeNo':
          return {
            ...current,
            boeNo: resize(current.boeNo === 'BOE-PENDING' ? '' : current.boeNo),
            boeDate: resize(current.boeDate),
          };
      }
    });
  };

  const resetDocumentCounts = () => setDocumentCounts(DEFAULT_DOCUMENT_COUNTS);

  const handleFileSimulate = (
    field: DocumentField,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const fileName = file.name;
      setField(field, fileName);
      setPendingFiles((current) => ({ ...current, [field]: file }));
      showToast(`Attached document: ${fileName}`);
    }
  };

  const startEdit = (s: Shipment) => {
    setEditingId(s.id);
    const editedForm = shipmentToForm(s);
    const counts: DocumentCounts = {
      poNo: documentCountFromValue(editedForm.poNo, 1),
      invoiceNo: documentCountFromValue(editedForm.invoiceNo, 1),
      blNo: documentCountFromValue(editedForm.blNo, 0),
      boeNo: documentCountFromValue(editedForm.boeNo, 0),
    };
    const resize = (value: string, count: number) => joinDocumentValues(splitDocumentValues(value, count));
    setFormData({
      ...editedForm,
      poNo: resize(editedForm.poNo, counts.poNo),
      poDate: resize(editedForm.poDate, counts.poNo),
      invoiceNo: resize(editedForm.invoiceNo, counts.invoiceNo),
      invoiceDate: resize(editedForm.invoiceDate, counts.invoiceNo),
      proformaInvoiceNo: resize(editedForm.proformaInvoiceNo, counts.invoiceNo),
      proformaInvoiceDate: resize(editedForm.proformaInvoiceDate, counts.invoiceNo),
      blNo: resize(editedForm.blNo === 'BL-PENDING' ? '' : editedForm.blNo, counts.blNo),
      blDate: resize(editedForm.blDate, counts.blNo),
      boeNo: resize(editedForm.boeNo === 'BOE-PENDING' ? '' : editedForm.boeNo, counts.boeNo),
      boeDate: resize(editedForm.boeDate, counts.boeNo),
    });
    setDocumentCounts(counts);
    setPendingFiles({});
    setShowErrors(false);
    setSelectedId(null);
    setPreviewShipment(null);
    setActiveTab('entry');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setFormData(emptyForm);
    resetDocumentCounts();
    setPendingFiles({});
    setShowErrors(false);
    setActiveTab('history');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    try {
      await deleteShipment(id);
      if (selectedId === id) setSelectedId(null);
      if (editingId === id) {
        setEditingId(null);
        setFormData(emptyForm);
        resetDocumentCounts();
        setPendingFiles({});
      }
      setDeleteTarget(null);
      showToast(`Shipment ${id} deleted`);
    } catch (deleteError) {
      showToast(deleteError instanceof Error ? deleteError.message : 'Could not delete shipment.');
    }
  };

  const handleClearForm = () => {
    setFormData(emptyForm);
    resetDocumentCounts();
    setPendingFiles({});
    setShowErrors(false);
    showToast('Form fields cleared');
  };

  const validateFormAndScroll = () => {
    const errs = validate(
      formData,
      activeMasterNames('modes').map((entry) => entry.name),
      documentCounts,
      proformaRequired,
    );
    if (Object.keys(errs).length > 0) {
      setShowErrors(true);
      setTimeout(() => {
        document.querySelector('[data-error="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
      return false;
    }
    return true;
  };

  const handlePreview = () => {
    if (!validateFormAndScroll()) return;
    const currentId = editingId || nextShipmentId(shipments, formData.materialId);
    const mockPreview = formToShipment(formData, currentId, toISODate(new Date()), undefined, selectedPaymentTerm);
    setPreviewShipment(mockPreview);
  };

  const handleInitiateSave = () => {
    if (!validateFormAndScroll()) return;
    setShowSaveConfirm(true);
  };

  const handleConfirmSave = async () => {
    setShowSaveConfirm(false);
    let saved: Shipment | null = null;
    const wasEditing = editingId !== null;

    try {
      if (formData.material.trim()) {
        const materialName = formData.material.trim();
        const materialResult = await ensureMasterEntries('materials', [materialName]);
        const materialError = materialResult.failures.get(normalizeMasterName(materialName));
        if (materialError) throw new Error(materialError);
      }

      let savedRecord: Shipment;
      if (editingId) {
        const prev = shipments.find((s) => s.id === editingId);
        if (!prev) {
          setEditingId(null);
          showToast('That shipment no longer exists.');
          return;
        }
        savedRecord = await updateShipment(formToShipment(formData, prev.id, prev.createdAt, prev, selectedPaymentTerm));
      } else {
        savedRecord = await addShipment(formToShipment(formData, '', toISODate(new Date()), undefined, selectedPaymentTerm));
      }
      saved = savedRecord;

      for (const upload of DOCUMENT_UPLOADS) {
        const file = pendingFiles[upload.field];
        if (!file) continue;
        await uploadAttachment(savedRecord.id, upload.type, file);
        setPendingFiles((current) => {
          const next = { ...current };
          delete next[upload.field];
          return next;
        });
      }

      showToast(`Shipment ${savedRecord.id} is saved`);
      setEditingId(null);
      setFormData(emptyForm);
      resetDocumentCounts();
      setPendingFiles({});
      setShowErrors(false);
      setActiveTab('history');
    } catch (saveError) {
      if (saved && !wasEditing) setEditingId(saved.id);
      const message = saveError instanceof Error ? saveError.message : 'Could not save shipment.';
      showToast(saved ? `Shipment ${saved.id} was saved, but an attachment failed: ${message}` : message);
    }
  };

  const selectedPaymentTerms = formData.paymentTermChoice;
  const paymentDueDateBasis = formData.paymentStatus === 'NOT PAID' && formData.paymentType !== 'LC'
    ? selectedPaymentTerm?.credit_basis
      ? creditBasisLabel(selectedPaymentTerm.credit_basis)
      : getPaymentTermDateBasis(selectedPaymentTerms)
    : null;
  const creditBaseISO = getPaymentBaseISO({
    invoiceDate: formData.invoiceDate,
    proformaInvoiceDate: formData.proformaInvoiceDate,
    blDate: formData.blDate,
    poDate: formData.poDate,
    paymentTerms: selectedPaymentTerms,
    creditDaysFrom: selectedPaymentTerm?.credit_basis ? creditBasisLabel(selectedPaymentTerm.credit_basis) : null,
  });
  const creditDue = getPaymentDueDate({
    paymentType: formData.paymentType,
    paymentTerms: selectedPaymentTerms,
    creditDays: selectedPaymentTerm?.credit_days ?? null,
    creditDaysFrom: selectedPaymentTerm?.credit_basis ? creditBasisLabel(selectedPaymentTerm.credit_basis) : null,
    invoiceDate: formData.invoiceDate,
    proformaInvoiceDate: formData.proformaInvoiceDate,
    blDate: formData.blDate,
    poDate: formData.poDate,
  });

  const filteredShipments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const shQuery = shNoSearch.trim().toLowerCase();

    // Excel Column Filters Normalized
    const colSupp = colFilterSupplier.trim().toLowerCase();
    const colInv = colFilterInvoice.trim().toLowerCase();
    const colMat = colFilterMaterial.trim().toLowerCase();
    const colBL = colFilterBL.trim().toLowerCase();
    const colBoe = colFilterBoe.trim().toLowerCase();
    const colPay = colFilterPayment.trim().toLowerCase();
    const colMatStat = colFilterMaterialStatus.trim().toLowerCase();

    return shipments.filter((item) => {
      // Direct SH. No / Shipment ID Filter
      const matchShNo = !shQuery || item.id.toLowerCase().includes(shQuery);

      // General Text Search Filter
      const matchSearch =
        !q ||
        item.id.toLowerCase().includes(q) ||
        item.supplier.toLowerCase().includes(q) ||
        item.poNo.toLowerCase().includes(q) ||
        item.invoiceNo.toLowerCase().includes(q) ||
        (item.proformaInvoiceNo ?? '').toLowerCase().includes(q) ||
        item.blNo.toLowerCase().includes(q) ||
        item.material.toLowerCase().includes(q) ||
        (item.materialId ?? '').toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        item.cha.toLowerCase().includes(q) ||
        item.modeOfShipment.toLowerCase().includes(q);

      // Top Dropdown Filters
      const matchMode = filterMode === 'all' || item.modeOfShipment === filterMode;
      const matchPayment = filterPayment === 'all' || item.paymentStatus === filterPayment;
      const matchDocStatus = filterDocStatus === 'all' || item.documentStatus === filterDocStatus;
      const matchMatStatus = filterMaterialStatus === 'all' || item.materialStatus === filterMaterialStatus;

      // Excel Column Header Filters
      const matchColSupplier = !colSupp || item.supplier.toLowerCase().includes(colSupp) || item.country.toLowerCase().includes(colSupp);
      const matchColInvoice = !colInv || item.invoiceNo.toLowerCase().includes(colInv) || item.poNo.toLowerCase().includes(colInv);
      const matchColMaterial = !colMat || item.material.toLowerCase().includes(colMat) || (item.materialId ?? '').toLowerCase().includes(colMat) || item.invoiceDate.toLowerCase().includes(colMat);
      const matchColBL = !colBL || item.blNo.toLowerCase().includes(colBL) || item.blDate.toLowerCase().includes(colBL);
      const matchColBoe = !colBoe || item.boeNo.toLowerCase().includes(colBoe) || item.cha.toLowerCase().includes(colBoe);
      const matchColPayment = !colPay || item.paymentStatus.toLowerCase().includes(colPay) || getPaymentTermsLabel(item).toLowerCase().includes(colPay);
      const matchColMatStat = !colMatStat || item.materialStatus.toLowerCase().includes(colMatStat);

      // PO Date Filter
      const itemHasPoDate = hasPoDate(item.poDate);
      let matchPoDate = false;

      if (showShipmentsWithoutPoDate) {
        matchPoDate = !itemHasPoDate;
      } else {
        if (!itemHasPoDate) {
          matchPoDate = false;
        } else {
          const poDates = (item.poDate || '').split('_').filter((d) => d && d !== '?');
          matchPoDate = poDates.some((dateVal) =>
            poDateMatchesRange(dateVal, historyPoDateRange.startDate, historyPoDateRange.endDate)
          );
        }
      }

      return (
        matchShNo &&
        matchSearch &&
        matchMode &&
        matchPayment &&
        matchDocStatus &&
        matchMatStatus &&
        matchPoDate &&
        matchColSupplier &&
        matchColInvoice &&
        matchColMaterial &&
        matchColBL &&
        matchColBoe &&
        matchColPayment &&
        matchColMatStat
      );
    });
  }, [
    shipments,
    searchTerm,
    shNoSearch,
    filterMode,
    filterPayment,
    filterDocStatus,
    filterMaterialStatus,
    historyPoDateRange,
    showShipmentsWithoutPoDate,
    colFilterSupplier,
    colFilterInvoice,
    colFilterMaterial,
    colFilterBL,
    colFilterBoe,
    colFilterPayment,
    colFilterMaterialStatus,
  ]);

  const historyPageCount = Math.max(1, Math.ceil(filteredShipments.length / HISTORY_PAGE_SIZE));
  const currentHistoryPage = Math.min(historyPage, historyPageCount - 1);
  const visibleShipments = filteredShipments.slice(
    currentHistoryPage * HISTORY_PAGE_SIZE,
    (currentHistoryPage + 1) * HISTORY_PAGE_SIZE,
  );
  const firstVisibleShipment = filteredShipments.length === 0 ? 0 : currentHistoryPage * HISTORY_PAGE_SIZE + 1;
  const lastVisibleShipment = Math.min((currentHistoryPage + 1) * HISTORY_PAGE_SIZE, filteredShipments.length);

  const handleExportExcel = () => {
    if (filteredShipments.length === 0) {
      alert('No records available to export.');
      return;
    }

    const exportRows = filteredShipments.map((s, idx) => {
      const due = getPaymentDueDate(s);
      return {
        'S.No': idx + 1,
        'Shipment ID': s.id,
        'Supplier Name': s.supplier,
        'PO Number': s.poNo,
        'PO Date': s.poDate || '',
        'Material ID': s.materialId || 'IC',
        'Material Description': s.material,
        'Mode of Shipment': getModeLabel(s),
        'Invoice Number': s.invoiceNo,
        'Invoice Date': s.invoiceDate,
        'Proforma Invoice Number': s.proformaInvoiceNo || '',
        'Proforma Invoice Date': s.proformaInvoiceDate || '',
        'BL Number': s.blNo,
        'BL Date': s.blDate,
        'Port of Loading': s.portOfLoading,
        'Port of Landing': s.portOfLanding || '',
        'MAWB': s.mawb || '-',
        'HAWB': s.hawb || '-',
        'CHA Agent': s.cha,
        'Country': s.country,
        'BOE Number': s.boeNo,
        'BOE Date': s.boeDate,
        'Document Status': s.documentStatus,
        'Payment Type': s.paymentType,
        'Payment Terms': getPaymentTermsLabel(s),
        'PRW Status': s.paymentStatus,
        'Payment Due Date': due ? toISODate(due) : 'N/A',
        'Bank Reference': s.bankReferenceNo || '-',
        'Material Status': s.materialStatus,
        'Warehouse': s.warehouseName || '',
        'Arrival Date': s.arrivedDate || '',
        'ETD': s.etd || '',
        'ETA': s.eta || '',
        'Lead Time (Days)': s.leadTime,
        'Documents Folder': s.docsFolderPath || '-',
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Shipment History');
    worksheet['!cols'] = Object.keys(exportRows[0]).map((key) => ({ wch: Math.max(key.length, 14) }));

    const fileName = `Shipments_History_${toISODate(new Date())}.xlsx`;
    XLSX.writeFile(workbook, fileName);
    showToast(`Exported ${filteredShipments.length} rows to ${fileName}`);
  };

  const handleExportCSV = () => {
    if (filteredShipments.length === 0) {
      alert('No records available to export.');
      return;
    }

    const exportRows = filteredShipments.map((s) => {
      const due = getPaymentDueDate(s);
      return {
        'ID': s.id,
        'Supplier': s.supplier,
        'PO No': s.poNo,
        'PO Date': s.poDate || '',
        'Material ID': s.materialId || 'IC',
        'Material': s.material,
        'Mode': getModeLabel(s),
        'Invoice No': s.invoiceNo,
        'Invoice Date': s.invoiceDate,
        'Proforma Invoice No': s.proformaInvoiceNo || '',
        'Proforma Invoice Date': s.proformaInvoiceDate || '',
        'BL No': s.blNo,
        'BL Date': s.blDate,
        'BOE No': s.boeNo,
        'BOE Date': s.boeDate,
        'Port': s.portOfLoading,
        'Port of Landing': s.portOfLanding || '',
        'CHA': s.cha,
        'Country': s.country,
        'Document Status': s.documentStatus,
        'Payment Terms': getPaymentTermsLabel(s),
        'PRW Status': s.paymentStatus,
        'Payment Due Date': due ? toISODate(due) : 'N/A',
        'Bank Reference': s.bankReferenceNo || '',
        'Material Status': s.materialStatus,
        'Warehouse': s.warehouseName || '',
        'Arrival Date': s.arrivedDate || '',
        'ETD': s.etd || '',
        'ETA': s.eta || '',
        'Lead Time': s.leadTime,
        'Documents Folder': s.docsFolderPath || '',
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const csvContent = XLSX.utils.sheet_to_csv(worksheet);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Shipments_${toISODate(new Date())}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Exported CSV successfully!');
  };

  const isEditing = editingId !== null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem', maxWidth: "100%", margin: '0 auto', width: '100%' }}>
      <style>{PAGE_CSS}</style>

      {error && (
        <div role="alert" style={{ padding: '0.75rem 1rem', borderRadius: 8, color: 'var(--accent-red)', background: 'rgba(239,68,68,0.12)' }}>
          Shipment data could not be loaded: {error}
        </div>
      )}
      {!ready && <div role="status">Loading shipments…</div>}

      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            top: '4.5rem',
            right: '1.5rem',
            zIndex: 10100,
            display: 'flex',
            alignItems: 'center',
            gap: '0.625rem',
            padding: '0.75rem 1.25rem',
            borderRadius: 8,
            background: 'var(--accent-green)',
            color: '#fff',
            fontWeight: 700,
            fontSize: 'var(--font-size-body)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
            animation: 'fadeUp 0.3s ease',
          }}
        >
          <CheckCircle2 size={20} />
          <span>{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', marginLeft: 8 }}
            aria-label="Dismiss"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ── Header Bar ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Link
            href="/"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 38,
              height: 38,
              borderRadius: 8,
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              color: 'var(--text-secondary)',
              textDecoration: 'none',
              boxShadow: 'var(--card-shadow)',
            }}
            title="Back to Dashboard"
          >
            <ArrowLeft size={18} />
          </Link>
          <h1 style={{ fontSize: 'var(--font-size-section-heading)', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.2 }}>
            Shipment Management Portal
          </h1>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg-secondary)',
            padding: '0.3rem',
            borderRadius: 10,
            border: '1px solid var(--border)',
            gap: '0.35rem',
          }}
        >
          {(
            [
              { id: 'entry', label: isEditing ? 'Edit Entry' : 'New Entry', icon: isEditing ? <Pencil size={16} /> : <Plus size={16} /> },
              { id: 'history', label: `History & Records (${shipments.length})`, icon: <TableIcon size={16} /> },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.55rem 1.15rem',
                  borderRadius: 7,
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: 'var(--font-size-body-compact)',
                  fontFamily: 'inherit',
                  background: active ? 'var(--accent-blue)' : 'transparent',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                  boxShadow: active ? '0 2px 8px rgba(59,130,246,0.3)' : 'none',
                  transition: 'all 0.15s ease',
                }}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 1: ENTRY / EDIT FORM
      ═══════════════════════════════════════════════════════════════════ */}
      {activeTab === 'entry' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {isEditing && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '0.7rem 1rem',
                borderRadius: 10,
                background: 'rgba(59,130,246,0.12)',
                border: '1px solid var(--accent-blue)',
                color: 'var(--text-primary)',
                fontSize: 'var(--font-size-body-compact)',
                fontWeight: 600,
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Pencil size={16} color="var(--accent-blue)" />
                Editing <strong>{editingId}</strong> — {formData.supplier || 'Untitled'}
              </span>
              <button type="button" onClick={cancelEdit} style={ghostButtonStyle}>
                Cancel edit
              </button>
            </div>
          )}

          {errorCount > 0 && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '0.7rem 1rem',
                borderRadius: 10,
                background: 'rgba(239,68,68,0.12)',
                border: '1px solid var(--accent-red)',
                color: 'var(--accent-red)',
                fontSize: 'var(--font-size-body-compact)',
                fontWeight: 700,
              }}
            >
              <AlertTriangle size={16} />
              {errorCount} field{errorCount > 1 ? 's need' : ' needs'} attention before this can be saved.
            </div>
          )}

          {masterDataError && (
            <div role="alert" style={{
              padding: '0.7rem 1rem', borderRadius: 10, background: 'rgba(239,68,68,0.12)',
              border: '1px solid var(--accent-red)', color: 'var(--accent-red)',
              fontSize: 'var(--font-size-body-compact)', fontWeight: 650,
            }}>
              {masterDataError} Check that the master tables are installed, then refresh this page.
            </div>
          )}

          <Section icon={<Building2 size={16} color="var(--accent-blue)" />} tint="#3b82f618" title="Supplier & Purchase Order">
            <div style={gridStyle}>
              <Field label="Material ID" id="materialId">
                <SearchableSelect
                  ariaLabel="Material ID"
                  value={formData.materialId}
                  onChange={(value) => setField('materialId', value)}
                  options={masterSelectOptions('material-id')}
                  placeholder="Select Material ID (e.g. IC)"
                  style={inputStyle}
                  allowCustom
                />
                {!activeMasterNames('material-id').length && <MasterSetupLink masterType="material-id" />}
              </Field>
              <Field label="Supplier Name" id="supplier" error={errors.supplier}>
                <SearchableSelect
                  ariaLabel="Supplier Name"
                  value={formData.supplier}
                  onChange={(value) => setField('supplier', value)}
                  options={masterSelectOptions('suppliers')}
                  placeholder="Search suppliers"
                  style={withError(inputStyle, errors.supplier)}
                />
                {!activeMasterNames('suppliers').length && <MasterSetupLink masterType="suppliers" />}
              </Field>

              <DocumentEntryFields
                title="Purchase Orders"
                numberLabel="PO number"
                dateLabel="PO date"
                id="poNo"
                count={documentCounts.poNo}
                minimum={0}
                numberValues={splitDocumentValues(formData.poNo, documentCounts.poNo)}
                dateValues={splitDocumentValues(formData.poDate, documentCounts.poNo)}
                error={errors.poNo ?? errors.poDate}
                numberError={errors.poNo}
                dateRequired={false}
                dateError={errors.poDate}
                onCountChange={(count) => changeDocumentCount('poNo', count)}
                onNumberChange={(index, value) => updateDocumentValue('poNo', index, value)}
                onDateChange={(index, value) => updateDocumentValue('poDate', index, value)}
              />

              <Field label="PO Document Attachment">
                <FileUploadZone
                  docName={formData.poDocName}
                  onFileChange={(e) => handleFileSimulate('poDocName', e)}
                  placeholder="Upload PO PDF/Scanned Copy"
                />
              </Field>
            </div>
          </Section>

          <Section icon={<Receipt size={16} color="var(--accent-purple)" />} tint="#8b5cf618" title="Material Description & Commercial / Proforma Invoices" delay={1}>
            <div style={gridStyle}>
              <Field label="Material / Product Description" span>
                <SearchableSelect
                  ariaLabel="Material / Product Description"
                  value={formData.material}
                  onChange={(value) => setField('material', value)}
                  options={masterSelectOptions('materials')}
                  placeholder="Search materials"
                  style={inputStyle}
                  allowCustom
                />
                {!activeMasterNames('materials').length && <MasterSetupLink masterType="materials" />}
              </Field>

              <DocumentEntryFields
                title="Invoices & Proforma Invoices"
                numberLabel="Invoice number"
                dateLabel="Invoice date"
                id="invoiceNo"
                count={documentCounts.invoiceNo}
                minimum={0}
                fullWidth
                numberValues={splitDocumentValues(formData.invoiceNo, documentCounts.invoiceNo)}
                dateValues={splitDocumentValues(formData.invoiceDate, documentCounts.invoiceNo)}
                error={errors.invoiceNo ?? errors.invoiceDate ?? errors.proformaInvoiceNo ?? errors.proformaInvoiceDate}
                numberError={errors.invoiceNo}
                dateRequired={paymentDueDateBasis === 'Invoice Date'}
                dateError={errors.invoiceDate}
                proformaRequired={proformaRequired}
                proformaNumbers={splitDocumentValues(formData.proformaInvoiceNo, documentCounts.invoiceNo)}
                proformaDates={splitDocumentValues(formData.proformaInvoiceDate, documentCounts.invoiceNo)}
                proformaNumberError={errors.proformaInvoiceNo}
                proformaDateError={errors.proformaInvoiceDate}
                onCountChange={(count) => changeDocumentCount('invoiceNo', count)}
                onNumberChange={(index, value) => updateDocumentValue('invoiceNo', index, value)}
                onDateChange={(index, value) => updateDocumentValue('invoiceDate', index, value)}
                onProformaNumberChange={(index, value) => updateDocumentValue('proformaInvoiceNo', index, value)}
                onProformaDateChange={(index, value) => updateDocumentValue('proformaInvoiceDate', index, value)}
              />

              <Field label="Invoice Document File" span>
                <FileUploadZone
                  docName={formData.invoiceDocName}
                  onFileChange={(e) => handleFileSimulate('invoiceDocName', e)}
                  placeholder="Upload Vendor Invoice (PDF)"
                />
              </Field>
            </div>
          </Section>

          <Section icon={<Navigation size={16} color="var(--accent-teal)" />} tint="#06b6d418" title="Mode of Shipment & Freight Documents" delay={2}>
            <div style={gridStyle}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Mode of Shipment</label>
                <SearchableSelect
                  ariaLabel="Mode of Shipment"
                  value={formData.modeOfShipment}
                  onChange={(value) => setField('modeOfShipment', value as ShipmentMode)}
                  options={masterSelectOptions('modes')}
                  placeholder="Search shipment modes"
                  style={selectStyle}
                />
                {!activeMasterNames('modes').length && <MasterSetupLink masterType="modes" />}
                {errors.modeOfShipment && <div style={{ ...errorTextStyle }}>{errors.modeOfShipment}</div>}
              </div>

              <Field label="Port of Loading / Airport">
                <SearchableSelect
                  ariaLabel="Port of Loading / Airport"
                  value={formData.portOfLoading}
                  onChange={(value) => setField('portOfLoading', value)}
                  options={masterSelectOptions('ports')}
                  placeholder="Search ports"
                  style={inputStyle}
                />
              </Field>

              <Field label="Port of Landing">
                <SearchableSelect
                  ariaLabel="Port of Landing"
                  value={formData.portOfLanding}
                  onChange={(value) => setField('portOfLanding', value)}
                  options={masterSelectOptions('ports')}
                  placeholder="Search ports"
                  style={inputStyle}
                />
              </Field>

              <DocumentEntryFields
                title="Bills of Lading (BL)"
                numberLabel="BL number"
                dateLabel="BL date"
                id="blNo"
                count={documentCounts.blNo}
                minimum={0}
                numberValues={splitDocumentValues(formData.blNo === 'BL-PENDING' ? '' : formData.blNo, documentCounts.blNo)}
                dateValues={splitDocumentValues(formData.blDate, documentCounts.blNo)}
                error={errors.blNo ?? errors.blDate}
                numberError={errors.blNo}
                dateRequired={paymentDueDateBasis === 'BL Date'}
                dateError={errors.blDate}
                onCountChange={(count) => changeDocumentCount('blNo', count)}
                onNumberChange={(index, value) => updateDocumentValue('blNo', index, value)}
                onDateChange={(index, value) => updateDocumentValue('blDate', index, value)}
              />

              <Field label="BL Document File">
                <FileUploadZone
                  docName={formData.blDocName}
                  onFileChange={(e) => handleFileSimulate('blDocName', e)}
                  placeholder="Upload BL Document (PDF)"
                />
              </Field>

              <Field label="MAWB (Master Air Waybill)">
                <input
                  type="text"
                  placeholder="e.g. 157-82749103"
                  value={formData.mawb}
                  onChange={(e) => setField('mawb', e.target.value)}
                  style={inputStyle}
                />
              </Field>
              <Field label="MAWB Document Attachment">
                <FileUploadZone
                  docName={formData.mawbDocName}
                  onFileChange={(e) => handleFileSimulate('mawbDocName', e)}
                  placeholder="Upload MAWB Attachment (PDF)"
                />
              </Field>

              <Field label="HAWB (House Air Waybill)">
                <input
                  type="text"
                  placeholder="e.g. HAWB-FRA-2026-99"
                  value={formData.hawb}
                  onChange={(e) => setField('hawb', e.target.value)}
                  style={inputStyle}
                />
              </Field>
              <Field label="HAWB Document Attachment">
                <FileUploadZone
                  docName={formData.hawbDocName}
                  onFileChange={(e) => handleFileSimulate('hawbDocName', e)}
                  placeholder="Upload HAWB Attachment (PDF)"
                />
              </Field>
            </div>
          </Section>

          <Section icon={<ShieldCheck size={16} color="var(--accent-green)" />} tint="#10b98118" title="Customs Clearance, BOE & CHA" delay={3}>
            <div style={gridStyle}>
              <Field label="Custom House Agent (CHA)">
                <SearchableSelect
                  ariaLabel="Custom House Agent (CHA)"
                  value={formData.cha}
                  onChange={(value) => setField('cha', value)}
                  options={masterSelectOptions('chas')}
                  placeholder="Search CHA agents"
                  style={inputStyle}
                />
                {!activeMasterNames('chas').length && <MasterSetupLink masterType="chas" />}
              </Field>

              <Field label="Document Status">
                <SearchableSelect
                  ariaLabel="Document Status"
                  value={formData.documentStatus}
                  onChange={(value) => setField('documentStatus', value as DocumentStatus)}
                  options={['Provided', 'Not Provided'].map((value) => ({ value, label: value }))}
                  placeholder="Search document statuses"
                  style={selectStyle}
                />
              </Field>

              <Field label="Country of Origin">
                <SearchableSelect
                  ariaLabel="Country of Origin"
                  value={formData.country}
                  onChange={(value) => setField('country', value)}
                  options={masterSelectOptions('countries')}
                  placeholder="Search countries"
                  style={inputStyle}
                />
              </Field>

              <DocumentEntryFields
                title="Bills of Entry (BOE)"
                numberLabel="BOE number"
                dateLabel="BOE date"
                id="boeNo"
                count={documentCounts.boeNo}
                minimum={0}
                numberValues={splitDocumentValues(formData.boeNo === 'BOE-PENDING' ? '' : formData.boeNo, documentCounts.boeNo)}
                dateValues={splitDocumentValues(formData.boeDate, documentCounts.boeNo)}
                error={errors.boeNo ?? errors.boeDate}
                numberError={errors.boeNo}
                dateRequired={false}
                dateError={errors.boeDate}
                onCountChange={(count) => changeDocumentCount('boeNo', count)}
                onNumberChange={(index, value) => updateDocumentValue('boeNo', index, value)}
                onDateChange={(index, value) => updateDocumentValue('boeDate', index, value)}
              />

              <Field label="BOE Document Attachment">
                <FileUploadZone
                  docName={formData.boeDocName}
                  onFileChange={(e) => handleFileSimulate('boeDocName', e)}
                  placeholder="Upload BOE Customs Stamp (PDF)"
                />
              </Field>
            </div>
          </Section>

          <Section icon={<CreditCard size={16} color="var(--accent-orange)" />} tint="#f59e0b18" title="Payment Terms" delay={4}>
            <div style={gridStyle}>
              <div>
                <label style={labelStyle}>Payment Type</label>
                <div style={{ ...inputStyle, minHeight: 40, display: 'flex', alignItems: 'center' }}>
                  {selectedPaymentTerm?.payment_type === 'LC' ? 'LC' : 'Others'}
                </div>
              </div>

              <Field label="Payment Terms" id="paymentTerms" error={errors.paymentTerms}>
                <SearchableSelect
                  ariaLabel="Payment Terms"
                  value={formData.paymentTermChoice}
                  onChange={(value) => {
                    setField('paymentTermChoice', value);
                    const selectedTerm = activeMasterNames('payment-terms').find((entry) => entry.name === value);
                    setField('paymentType', selectedTerm?.payment_type === 'LC' ? 'LC' : 'Others');
                  }}
                  options={masterSelectOptions('payment-terms')}
                  placeholder="Search payment terms"
                  style={withError(selectStyle, errors.paymentTerms)}
                />
                {!activeMasterNames('payment-terms').length && <MasterSetupLink masterType="payment-terms" />}
              </Field>

              <Field
                label="Bank Reference Number"
                id="bankReferenceNo"
                error={errors.bankReferenceNo}
              >
                <input
                  type="text"
                  placeholder="e.g. ICICI/FX/2026/08142"
                  value={formData.bankReferenceNo}
                  onChange={(e) => setField('bankReferenceNo', e.target.value)}
                  style={withError(inputStyle, errors.bankReferenceNo)}
                />
                <div style={hintStyle}>
                  {formData.paymentType === 'LC' ? 'Required for LC payments.' : 'Optional for this payment type.'}
                </div>
              </Field>

              <Field label="PRW / Payment Status" id="paymentStatus" error={errors.paymentStatus}>
                <SearchableSelect
                  ariaLabel="PRW / Payment Status"
                  value={formData.paymentStatus}
                  onChange={(value) => setField('paymentStatus', value as PaymentStatus)}
                  options={masterSelectOptions('prw')}
                  placeholder="Search PRW / payment statuses"
                  style={selectStyle}
                />
                {!activeMasterNames('prw').length && <MasterSetupLink masterType="prw" />}
              </Field>

              {paymentDueDateBasis && creditDue && selectedPaymentTerms && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <InfoBox>
                    <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: 'var(--font-size-body)' }}>
                      Calculated due date from payment terms
                    </div>
                    <div style={{ marginTop: 4, color: 'var(--text-secondary)', fontSize: 'var(--font-size-body-compact)' }}>
                      {selectedPaymentTerms}: <strong>{formatDMY(creditBaseISO)}</strong>
                      {'  →  '}
                      Due date: <strong>{formatDMY(creditDue)}</strong>
                    </div>
                  </InfoBox>
                </div>
              )}
            </div>
          </Section>

          <Section icon={<Calendar size={16} color="var(--accent-blue)" />} tint="#3b82f618" title="Material Status, Arrival Date & Documents Link" delay={5}>
            <div style={gridStyle}>
              <Field label="Material Status">
                <SearchableSelect
                  ariaLabel="Material Status"
                  value={formData.materialStatus}
                  onChange={(value) => setField('materialStatus', value as MaterialStatus)}
                  options={['Pending Shipment', 'In Transit', 'At Port', 'Customs Clearance', 'Arrived'].map((value) => ({ value, label: value }))}
                  placeholder="Search material statuses"
                  style={selectStyle}
                />
              </Field>

              <Field label="Warehouse Name">
                <SearchableSelect
                  ariaLabel="Warehouse Name"
                  value={formData.warehouseName}
                  onChange={(value) => setField('warehouseName', value)}
                  options={masterSelectOptions('warehouses')}
                  placeholder="Search warehouses"
                  style={inputStyle}
                />
              </Field>

              {formData.materialStatus === 'Arrived' ? (
                <Field label="Arrival Date" id="arrivedDate" error={errors.arrivedDate}>
                  <DateField
                    value={formData.arrivedDate}
                    onChange={(v) => setField('arrivedDate', v)}
                    invalid={!!errors.arrivedDate}
                  />
                </Field>
              ) : (
                <>
                  <Field label="ETD (Expected to Depart) — optional">
                    <DateField value={formData.etd} onChange={(v) => setField('etd', v)} />
                  </Field>
                  <Field label="ETA (Expected to Arrive) — optional">
                    <DateField value={formData.eta} onChange={(v) => setField('eta', v)} />
                  </Field>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <InfoBox>
                      <div style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: 'var(--font-size-body)' }}>
                        {formatEtdEta(formData)}
                      </div>
                      <div style={{ marginTop: 4, color: 'var(--text-muted)', fontSize: 'var(--font-size-compact)' }}>
                        {getDocumentRemark(formData.documentStatus)}
                      </div>
                    </InfoBox>
                  </div>
                </>
              )}

              <Field label="Lead Time (Days)">
                <input
                  type="number"
                  placeholder="e.g. 45"
                  value={formData.leadTime}
                  onChange={(e) => setField('leadTime', e.target.value)}
                  style={inputStyle}
                />
              </Field>

              <Field label="Documents Folder (server managed)" span>
                <input
                  type="text"
                  placeholder="Assigned when the shipment is saved"
                  value={formData.link}
                  readOnly
                  style={inputStyle}
                />
                <div style={hintStyle}>Uploaded documents are stored in this server-managed folder.</div>
              </Field>
            </div>
          </Section>

          {/* ── Bottom Action Bar (Clear, Preview, Save) ── */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: '0.875rem',
              padding: '1.25rem',
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              boxShadow: 'var(--card-shadow)',
            }}
          >
            <button type="button" onClick={handleClearForm} style={ghostButtonStyle}>
              <RotateCcw size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
              <span>Clear</span>
            </button>

            <button
              type="button"
              onClick={handlePreview}
              style={{
                ...ghostButtonStyle,
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}
            >
              <Eye size={18} color="var(--accent-blue)" />
              <span>Preview</span>
            </button>

            <button
              type="button"
              onClick={handleInitiateSave}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.65rem 1.75rem',
                borderRadius: 8,
                background: 'var(--accent-blue)',
                border: 'none',
                color: '#ffffff',
                fontSize: 'var(--font-size-body)',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 16px rgba(59,130,246,0.35)',
                fontFamily: 'inherit',
              }}
            >
              <Save size={18} />
              <span>{isEditing ? 'Update' : 'Save'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 2: HISTORY & EXPORT
      ═══════════════════════════════════════════════════════════════════ */}
      {activeTab === 'history' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card fade-up" style={{ padding: '1.125rem', display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem', flex: 1, minWidth: 320, flexWrap: 'wrap' }}>
                {/* ── General Search Bar ── */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.625rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: '0.45rem 0.75rem',
                    flex: 2,
                    minWidth: 220,
                  }}
                >
                  <Search size={16} color="var(--text-muted)" />
                  <input
                    type="text"
                    placeholder="Search supplier, PO, Invoice, BL, material..."
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setHistoryPage(0);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      width: '100%',
                      color: 'var(--text-primary)',
                      fontSize: 'var(--font-size-body-compact)',
                      fontFamily: 'inherit',
                    }}
                  />
                  {searchTerm && (
                    <button
                      onClick={() => {
                        setSearchTerm('');
                        setHistoryPage(0);
                      }}
                      style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                      aria-label="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* ── Dedicated SH. No Search Bar ── */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.625rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: '0.45rem 0.75rem',
                    flex: 1,
                    minWidth: 160,
                  }}
                >
                  <Search size={16} color="var(--accent-blue)" />
                  <input
                    type="text"
                    placeholder="SH. No / ID (e.g. IC0512)"
                    value={shNoSearch}
                    onChange={(e) => {
                      setShNoSearch(e.target.value);
                      setHistoryPage(0);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      width: '100%',
                      color: 'var(--text-primary)',
                      fontSize: 'var(--font-size-body-compact)',
                      fontFamily: 'inherit',
                      fontWeight: 600,
                    }}
                  />
                  {shNoSearch && (
                    <button
                      onClick={() => {
                        setShNoSearch('');
                        setHistoryPage(0);
                      }}
                      style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                      aria-label="Clear SH. No search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                <input
                  ref={importFileInput}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleImportFile}
                  style={{ display: 'none' }}
                  aria-label="Select shipment Excel workbook"
                />
                <button
                  type="button"
                  onClick={() => importFileInput.current?.click()}
                  disabled={Boolean(importProgress)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.5rem 0.875rem',
                    borderRadius: 8,
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-primary)',
                    fontSize: 'var(--font-size-compact)',
                    fontWeight: 700,
                    cursor: importProgress ? 'not-allowed' : 'pointer',
                    fontFamily: 'inherit',
                    opacity: importProgress ? 0.6 : 1,
                  }}
                  title="Import shipment rows from an Excel workbook"
                >
                  <UploadCloud size={14} color="var(--accent-blue)" />
                  <span>Import Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.5rem 0.875rem',
                    borderRadius: 8,
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-primary)',
                    fontSize: 'var(--font-size-compact)',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                  title="Export filtered records to standard CSV"
                >
                  <Download size={14} color="var(--accent-purple)" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.5rem 1rem',
                    borderRadius: 8,
                    background: 'var(--accent-green)',
                    border: 'none',
                    color: '#ffffff',
                    fontSize: 'var(--font-size-compact)',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    boxShadow: '0 3px 10px rgba(16,185,129,0.3)',
                  }}
                  title="Export full Excel workbook (.xlsx)"
                >
                  <Download size={14} />
                  <span>Export Excel (.xlsx)</span>
                </button>
              </div>
            </div>

            {(importError || importPreview || importProgress || importReport) && (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
                padding: '0.85rem 1rem',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--bg-secondary)',
              }}>
                {importFileName && <strong style={{ color: 'var(--text-primary)' }}>{importFileName}</strong>}
                {importError && (
                  <div role="alert" style={{ color: 'var(--accent-red)', fontSize: 'var(--font-size-body-compact)' }}>
                    {importError}
                  </div>
                )}
                {importPreview && (
                  <>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-body-compact)' }}>
                      Sheet: <strong>{importPreview.sheetName}</strong> · {importPreview.rows.length} rows with shipment data ·{' '}
                      {importPreview.rows.filter((row) => shipmentImportRowIssues(row).length === 0).length} rows have SH. No, Supplier, PO No, and Invoice No.
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {importPreview.matchedColumns.map(({ field, header }) => (
                        <span key={field} style={{
                          padding: '0.2rem 0.45rem',
                          borderRadius: 5,
                          background: 'var(--bg-card)',
                          color: 'var(--text-secondary)',
                          fontSize: 'var(--font-size-micro)',
                        }}>
                          {header} → {field === 'shipmentId' ? 'shipment ID' : field.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}
                        </span>
                      ))}
                    </div>
                    {!importPreview.matchedColumns.some(({ field }) => field === 'poDate') && (
                      <div style={{ color: 'var(--accent-orange)', fontSize: 'var(--font-size-compact)' }}>
                        This workbook has no PO Date column. Imports will keep PO dates blank; normal form entries still require PO dates.
                      </div>
                    )}
                    <div style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-compact)' }}>
                      SH. No values will be preserved. Rows with existing IDs or invalid master values will be reported. New suppliers and materials will be added to their master tables. ETA/ETD text in the Material status column is recognized. Workbook Link paths are not copied as attachments.
                    </div>
                    {importPreview.rows.length > 0 && (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ borderCollapse: 'collapse', minWidth: 520, width: '100%', fontSize: 'var(--font-size-compact)' }}>
                          <thead>
                            <tr>
                              {['Excel row', 'SH. No', 'Supplier', 'PO No', 'Invoice No'].map((label) => (
                                <th key={label} style={{ textAlign: 'left', padding: '0.35rem', borderBottom: '1px solid var(--border)', color: 'var(--text-muted)' }}>{label}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {importPreview.rows.slice(0, 5).map((row) => (
                              <tr key={row.rowNumber}>
                                <td style={{ padding: '0.35rem' }}>{row.rowNumber}</td>
                                <td style={{ padding: '0.35rem' }}>{row.shipmentId || '-'}</td>
                                <td style={{ padding: '0.35rem' }}>{row.fields.supplier || '-'}</td>
                                <td style={{ padding: '0.35rem' }}>{row.fields.poNo || '-'}</td>
                                <td style={{ padding: '0.35rem' }}>{row.fields.invoiceNo || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                      <button
                        type="button"
                        onClick={() => void handleImportShipments()}
                        disabled={
                          Boolean(importProgress)
                          || Boolean(importPreview.missingRequiredColumns.length)
                          || !importPreview.rows.some((row) => (
                            existingShipmentIds.has(row.shipmentId.trim().toLocaleLowerCase())
                            || shipmentImportRowIssues(row).length === 0
                          ))
                          || !MASTER_TYPES.every((type) => Array.isArray(masterOptions[type]))
                        }
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 7,
                          border: 'none',
                          borderRadius: 8,
                          background: 'var(--accent-blue)',
                          color: '#fff',
                          fontFamily: 'inherit',
                          fontSize: 'var(--font-size-compact)',
                          fontWeight: 700,
                          cursor: importProgress ? 'not-allowed' : 'pointer',
                          padding: '0.5rem 0.85rem',
                          opacity: importProgress ? 0.6 : 1,
                        }}
                      >
                        <UploadCloud size={15} />
                        Import {importPreview.rows.filter((row) => (
                          !existingShipmentIds.has(row.shipmentId.trim().toLocaleLowerCase())
                          && shipmentImportRowIssues(row).length === 0
                        )).length} new rows
                      </button>
                      {importProgress && <span role="status" style={{ color: 'var(--accent-blue)', fontSize: 'var(--font-size-compact)' }}>{importProgress}</span>}
                    </div>
                  </>
                )}
                {importReport && (
                  <div role="status" style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-body-compact)' }}>
                    Imported {importReport.imported} shipments; skipped {importReport.skipped} existing shipment IDs without changing them.
                    {MASTER_TYPES.filter((type) => Boolean(importReport.mastersCreated[type])).map((type) => (
                      <span key={type}> Added {importReport.mastersCreated[type]} {MASTER_LABELS[type].toLocaleLowerCase()} to master data.</span>
                    ))}
                    {(importReport.mastersCreated['payment-terms'] ?? 0) > 0 && (
                      <span> New payment terms were saved as OTHER and marked for business review; credit days/date basis were not guessed.</span>
                    )}
                    {importReport.failures.length > 0 && (
                      <div style={{ marginTop: 6, color: 'var(--accent-red)' }}>
                        {importReport.failures.length} row(s) need attention:
                        <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.25rem', maxHeight: 180, overflowY: 'auto' }}>
                          {importReport.failures.slice(0, 30).map((failure, index) => (
                            <li key={`${failure.rowNumber}-${index}`}>Excel row {failure.rowNumber}: {failure.message}</li>
                          ))}
                        </ul>
                        {importReport.failures.length > 30 && <span>Showing the first 30 errors.</span>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'end', flexWrap: 'wrap', gap: '0.75rem', borderTop: '1px solid var(--border)', paddingTop: '0.75rem' }}>
              <label style={{ ...labelStyle, display: 'grid', gap: 4, marginBottom: 0 }}>
                PO Date From
                <input
                  type="date"
                  aria-label="History PO date from"
                  value={historyPoDateRange.startDate}
                  max={historyPoDateRange.endDate || undefined}
                  onChange={(event) => {
                    setHistoryPoDateRange((range) => ({ ...range, startDate: event.target.value }));
                    setHistoryPage(0);
                  }}
                  style={{ ...filterSelectStyle, minWidth: 165, color: 'var(--text-primary)' }}
                />
              </label>
              <label style={{ ...labelStyle, display: 'grid', gap: 4, marginBottom: 0 }}>
                PO Date To
                <input
                  type="date"
                  aria-label="History PO date to"
                  value={historyPoDateRange.endDate}
                  min={historyPoDateRange.startDate || undefined}
                  onChange={(event) => {
                    setHistoryPoDateRange((range) => ({ ...range, endDate: event.target.value }));
                    setHistoryPage(0);
                  }}
                  style={{ ...filterSelectStyle, minWidth: 165, color: 'var(--text-primary)' }}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setHistoryPoDateRange({ startDate: '', endDate: '' });
                  setHistoryPage(0);
                }}
                style={{ ...ghostButtonStyle, minHeight: 34 }}
              >
                All dates
              </button>
              <button
                type="button"
                onClick={() => {
                  setHistoryPoDateRange(getDefaultPoDateRange('year'));
                  setHistoryPage(0);
                }}
                style={{ ...ghostButtonStyle, minHeight: 34 }}
              >
                This financial year
              </button>
              <button
                type="button"
                aria-pressed={showShipmentsWithoutPoDate}
                onClick={() => {
                  setShowShipmentsWithoutPoDate((show) => !show);
                  setHistoryPage(0);
                }}
                style={{
                  ...ghostButtonStyle,
                  minHeight: 34,
                  background: showShipmentsWithoutPoDate ? 'var(--accent-blue)' : undefined,
                  color: showShipmentsWithoutPoDate ? '#fff' : undefined,
                }}
              >
                {showShipmentsWithoutPoDate ? 'Only showing records without PO date' : 'Show records without PO date'}
              </button>
              
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '0.625rem',
                borderTop: '1px solid var(--border)',
                paddingTop: '0.75rem',
              }}
            >
              <div>
                <label style={{ ...labelStyle, marginBottom: 2 }}>Mode</label>
                <SearchableSelect
                  ariaLabel="Filter by mode"
                  value={filterMode}
                  onChange={(value) => {
                    setFilterMode(value);
                    setHistoryPage(0);
                  }}
                  placeholder="Search modes"
                  options={[{ value: 'all', label: 'All Modes' }, ...Array.from(new Set(shipments.map((shipment) => shipment.modeOfShipment)))
                    .sort((left, right) => left.localeCompare(right))
                    .map((mode) => ({ value: mode, label: mode }))]}
                  style={filterSelectStyle}
                />
              </div>

              <div>
                <label style={{ ...labelStyle, marginBottom: 2 }}>PRW Status</label>
                <SearchableSelect
                  ariaLabel="Filter by PRW status"
                  value={filterPayment}
                  onChange={(value) => {
                    setFilterPayment(value);
                    setHistoryPage(0);
                  }}
                  placeholder="Search PRW statuses"
                  options={[{ value: 'all', label: 'All PRW statuses' }, ...PAYMENT_STATUSES.map((value) => ({ value, label: value }))]}
                  style={filterSelectStyle}
                />
              </div>

              <div>
                <label style={{ ...labelStyle, marginBottom: 2 }}>Document Status</label>
                <SearchableSelect
                  ariaLabel="Filter by document status"
                  value={filterDocStatus}
                  onChange={(value) => {
                    setFilterDocStatus(value);
                    setHistoryPage(0);
                  }}
                  placeholder="Search document statuses"
                  options={['all', 'Provided', 'Not Provided'].map((value) => ({
                    value,
                    label: value === 'all' ? 'All Document Statuses' : value,
                  }))}
                  style={filterSelectStyle}
                />
              </div>

              <div>
                <label style={{ ...labelStyle, marginBottom: 2 }}>Material Status</label>
                <SearchableSelect
                  ariaLabel="Filter by material status"
                  value={filterMaterialStatus}
                  onChange={(value) => {
                    setFilterMaterialStatus(value);
                    setHistoryPage(0);
                  }}
                  placeholder="Search material statuses"
                  options={['all', 'Pending Shipment', 'In Transit', 'At Port', 'Customs Clearance', 'Arrived'].map((value) => ({
                    value,
                    label: value === 'all' ? 'All Material Statuses' : value,
                  }))}
                  style={filterSelectStyle}
                />
              </div>
            </div>
          </div>

          <div className="card fade-up delay-1" style={{ padding: '1.125rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div style={{ fontSize: 'var(--font-size-heading)', fontWeight: 700, color: 'var(--text-primary)' }}>
                Shipment Register & Records ({filteredShipments.length} matching)
              </div>
              <div style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>Click View to open the full details</div>
            </div>

            <div
              style={{
                height: 'auto',
                maxHeight: '800px',
                overflow: 'auto',
                width: '100%',
                position: 'relative',
                border: '1px solid var(--border)',
                borderRadius: '8px',
              }}
            >
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'separate',
                  borderSpacing: 0,
                  textAlign: 'left',
                  minWidth: 1450,
                  tableLayout: 'fixed',
                }}
              >
                <colgroup>
                  <col style={{ width: '120px' }} />
                  <col style={{ width: '200px' }} />
                  <col style={{ width: '180px' }} />
                  <col style={{ width: '200px' }} />
                  <col style={{ width: '160px' }} />
                  <col style={{ width: '180px' }} />
                  <col style={{ width: '200px' }} />
                  <col style={{ width: '160px' }} />
                  <col style={{ width: '140px' }} />
                </colgroup>

                <thead>
                  <tr>
                    <th style={stickyHeaderStyleLeft}>ID / Mode</th>

                    {/* Supplier Header & Filter */}
                    <th style={stickyHeaderStyle}>
                      <div>SUPPLIER & COUNTRY</div>
                      <input
                        type="text"
                        placeholder="Filter..."
                        value={colFilterSupplier}
                        onChange={(e) => { setColFilterSupplier(e.target.value); setHistoryPage(0); }}
                        style={headerInputStyle}
                      />
                    </th>

                    {/* PO & Invoice Header & Filter */}
                    <th style={stickyHeaderStyle}>
                      <div>PO & INVOICE</div>
                      <input
                        type="text"
                        placeholder="Filter..."
                        value={colFilterInvoice}
                        onChange={(e) => { setColFilterInvoice(e.target.value); setHistoryPage(0); }}
                        style={headerInputStyle}
                      />
                    </th>

                    {/* Material Name Header & Filter */}
                    <th style={stickyHeaderStyle}>
                      <div>MATERIAL NAME</div>
                      <input
                        type="text"
                        placeholder="Filter Material / ID..."
                        value={colFilterMaterial}
                        onChange={(e) => { setColFilterMaterial(e.target.value); setHistoryPage(0); }}
                        style={headerInputStyle}
                      />
                    </th>

                    {/* BL Number Header & Filter */}
                    <th style={stickyHeaderStyle}>
                      <div>BL NUMBER</div>
                      <input
                        type="text"
                        placeholder="Filter BL..."
                        value={colFilterBL}
                        onChange={(e) => { setColFilterBL(e.target.value); setHistoryPage(0); }}
                        style={headerInputStyle}
                      />
                    </th>

                    {/* BOE / CHA Header & Filter */}
                    <th style={stickyHeaderStyle}>
                      <div>BOE / CHA</div>
                      <input
                        type="text"
                        placeholder="Filter BOE/CHA..."
                        value={colFilterBoe}
                        onChange={(e) => { setColFilterBoe(e.target.value); setHistoryPage(0); }}
                        style={headerInputStyle}
                      />
                    </th>

                    {/* Payment Terms & PRW Header & Filter */}
                    <th style={stickyHeaderStyle}>
                      <div>PAYMENT TERMS & PRW</div>
                      <input
                        type="text"
                        placeholder="Filter Terms..."
                        value={colFilterPayment}
                        onChange={(e) => { setColFilterPayment(e.target.value); setHistoryPage(0); }}
                        style={headerInputStyle}
                      />
                    </th>

                    {/* Material Status Header & Filter */}
                    <th style={stickyHeaderStyle}>
                      <div>MATERIAL STATUS</div>
                      <input
                        type="text"
                        placeholder="Filter Status..."
                        value={colFilterMaterialStatus}
                        onChange={(e) => { setColFilterMaterialStatus(e.target.value); setHistoryPage(0); }}
                        style={headerInputStyle}
                      />
                    </th>

                    <th style={stickyHeaderStyleRight}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredShipments.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                        No shipment records match your search filter criteria.
                      </td>
                    </tr>
                  ) : (
                    visibleShipments.map((item, idx) => {
                      const dueDate = getPaymentDueDate(item);
                      const period = getPaymentPeriod(item);
                      const isOverdue = !!dueDate && item.paymentStatus === 'NOT PAID' && (getDaysUntilDue(item) ?? 0) < 0;
                      const isSelected = item.id === selectedId;

                      const rowBg = isSelected
                        ? 'rgba(59,130,246,0.1)'
                        : idx % 2 === 1
                        ? 'var(--bg-secondary)'
                        : 'var(--bg-card)';

                      return (
                        <tr
                          key={item.id}
                          style={{
                            background: rowBg,
                            transition: 'background 0.15s ease',
                          }}
                        >
                          <td
                            style={{
                              position: 'sticky',
                              left: 0,
                              zIndex: 2,
                              background: rowBg,
                              padding: '0.75rem 0.85rem',
                              whiteSpace: 'nowrap',
                              borderBottom: '1px solid var(--border)',
                              boxShadow: '2px 0 5px rgba(0,0,0,0.05)',
                              verticalAlign: 'top',
                            }}
                          >
                            <div style={{ fontWeight: 800, color: 'var(--accent-blue)', fontSize: 'var(--font-size-body-compact)' }}>{item.id}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)' }}>
                              <ModeIcon mode={item.modeOfShipment} size={12} />
                              <span>{getModeLabel(item)}</span>
                            </div>
                          </td>

                          <td style={{ padding: '0.75rem 0.85rem', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                            <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: 'var(--font-size-body-compact)' }}>{item.supplier}</div>
                            <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)', marginTop: 2 }}>
                              {item.country} • {item.portOfLoading}
                            </div>
                          </td>

                          <td style={{ padding: '0.75rem 0.85rem', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 'var(--font-size-compact)' }}>{item.invoiceNo}</div>
                            <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)', marginTop: 2 }}>
                              PO: {item.poNo}
                              {item.poDate ? ` (${formatDMY(item.poDate)})` : ''}
                            </div>
                          </td>

                          {/* Updated Material Name cell showing Material ID & Invoice Date */}
                          <td style={{ padding: '0.75rem 0.85rem', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 'var(--font-size-compact)' }}>
                              {item.material || '-'}
                            </div>
                            <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)', marginTop: 2 }}>
                              ID: {item.materialId || '-'}
                            </div>
                            <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)', marginTop: 2 }}>
                              Inv Date: {formatDMY(item.invoiceDate) || '-'}
                            </div>
                          </td>

                          <td style={{ padding: '0.75rem 0.85rem', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 'var(--font-size-compact)' }}>
                              {item.blNo || '-'}
                            </div>
                            <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)', marginTop: 2 }}>
                              BL Date: {formatDMY(item.blDate) || '-'}
                            </div>
                          </td>

                          <td style={{ padding: '0.75rem 0.85rem', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                            <div style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-primary)', fontWeight: 600 }}>{item.boeNo || '-'}</div>
                            <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)', marginTop: 2 }}>
                              BOE Date: {formatDMY(item.boeDate) || '-'}
                            </div>
                            <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)', marginTop: 2 }}>CHA: {item.cha}</div>
                          </td>

                          <td style={{ padding: '0.75rem 0.85rem', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                            <PaymentBadge status={item.paymentStatus} />
                            <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-primary)', fontWeight: 600, marginTop: 4 }}>
                              {getPaymentTermsLabel(item)}
                            </div>
                            {period && (
                              <div style={{ fontSize: 'var(--font-size-tiny)', color: isOverdue ? 'var(--accent-red)' : 'var(--text-muted)', marginTop: 2 }}>
                                {formatDMY(period.from)} → {formatDMY(period.to)}
                                {isOverdue && ' (Overdue)'}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '0.75rem 0.85rem', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>
                            <span
                              style={{
                                fontSize: 'var(--font-size-tiny)',
                                fontWeight: 700,
                                padding: '3px 8px',
                                borderRadius: 6,
                                background: 'var(--bg-card)',
                                border: '1px solid var(--border)',
                                color: 'var(--text-primary)',
                                display: 'inline-block',
                              }}
                            >
                              {item.materialStatus}
                            </span>
                            <div style={{ fontSize: 'var(--font-size-tiny)', color: 'var(--text-muted)', marginTop: 4 }}>
                              {item.materialStatus === 'Arrived' ? (
                                <>Arrived : {formatDMY(item.arrivedDate) || '?'}</>
                              ) : (
                                <>
                                  {formatEtdEta(item)}
                                  <div>{getDocumentRemark(item.documentStatus)}</div>
                                </>
                              )}
                            </div>
                          </td>

                          <td
                            style={{
                              position: 'sticky',
                              right: 0,
                              zIndex: 2,
                              background: rowBg,
                              padding: '0.75rem 0.85rem',
                              whiteSpace: 'nowrap',
                              borderBottom: '1px solid var(--border)',
                              boxShadow: '-2px 0 5px rgba(0,0,0,0.05)',
                              verticalAlign: 'top',
                            }}
                          >
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <button type="button" onClick={() => setSelectedId(item.id)} style={rowButtonStyle} title="View complete shipment info">
                                <Eye size={13} color="var(--accent-blue)" />
                                <span>View</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                style={{ ...rowButtonStyle, padding: '0.3rem 0.45rem' }}
                                title="Edit shipment"
                                aria-label={`Edit ${item.id}`}
                              >
                                <Pencil size={13} color="var(--accent-orange)" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                style={{ ...rowButtonStyle, padding: '0.3rem 0.45rem' }}
                                title="Delete shipment"
                                aria-label={`Delete ${item.id}`}
                              >
                                <Trash2 size={13} color="var(--accent-red)" />
                              </button>
                              {item.link && (
                                <a
                                  href={item.link}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ ...rowButtonStyle, padding: '0.3rem 0.45rem', textDecoration: 'none' }}
                                  title="Open documents (PDF)"
                                  aria-label={`Open documents for ${item.id}`}
                                >
                                  <Paperclip size={13} color="var(--text-secondary)" />
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.75rem' }}>
              <span style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)' }}>
                Showing {firstVisibleShipment}–{lastVisibleShipment} of {filteredShipments.length} records
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setHistoryPage((page) => Math.max(0, page - 1))}
                  disabled={currentHistoryPage === 0}
                  style={{ ...ghostButtonStyle, minHeight: 34, opacity: currentHistoryPage === 0 ? 0.5 : 1 }}
                >
                  Previous
                </button>
                <span style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-secondary)' }}>
                  Page {currentHistoryPage + 1} of {historyPageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setHistoryPage((page) => Math.min(historyPageCount - 1, page + 1))}
                  disabled={currentHistoryPage >= historyPageCount - 1}
                  style={{ ...ghostButtonStyle, minHeight: 34, opacity: currentHistoryPage >= historyPageCount - 1 ? 0.5 : 1 }}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedShipment && (
        <ShipmentDrawer
          s={selectedShipment}
          isPreview={!!previewShipment}
          onClose={() => {
            setSelectedId(null);
            setPreviewShipment(null);
          }}
          onEdit={() => {
            if (previewShipment) {
              setPreviewShipment(null);
            } else {
              startEdit(selectedShipment);
            }
          }}
          onDelete={() => setDeleteTarget(selectedShipment)}
        />
      )}

      {showSaveConfirm && (
        <ConfirmDialog
          title={isEditing ? `Update Shipment ${editingId}?` : `Save Shipment ${nextShipmentId(shipments, formData.materialId)}?`}
          message={`Are you sure you want to save this shipment record for ${formData.supplier || 'this supplier'}?`}
          confirmLabel={isEditing ? 'Confirm Update' : 'Confirm Save'}
          onCancel={() => setShowSaveConfirm(false)}
          onConfirm={handleConfirmSave}
          accentColor="var(--accent-blue)"
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={`Delete ${deleteTarget.id}?`}
          message={`${deleteTarget.supplier} • ${deleteTarget.poNo} and all related shipment data and attachments will be permanently deleted. This cannot be undone.`}
          confirmLabel="Delete"
          onCancel={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          accentColor="var(--accent-red)"
        />
      )}
    </div>
  );
}

function ShipmentDrawer({
  s,
  isPreview,
  onClose,
  onEdit,
  onDelete,
}: {
  s: Shipment & { mawbDocument?: ShipmentDocument; hawbDocument?: ShipmentDocument };
  isPreview?: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { fetchWithAuth } = useAuth();
  const [documentError, setDocumentError] = useState<string | null>(null);
  const due = getPaymentDueDate(s);
  const period = getPaymentPeriod(s);
  const daysLeft = getDaysUntilDue(s);

  const docs: { label: string; doc?: ShipmentDocument }[] = [
    { label: 'PO', doc: s.poDocument },
    { label: 'Invoice', doc: s.invoiceDocument },
    { label: 'BL', doc: s.blDocument },
    { label: 'MAWB', doc: s.mawbDocument },
    { label: 'HAWB', doc: s.hawbDocument },
    { label: 'BOE', doc: s.boeDocument },
  ];
  const attached = docs.filter((d) => d.doc);
  const completeness = getShipmentCompleteness(s);

  const openDocument = async (event: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    event.preventDefault();
    setDocumentError(null);
    const documentWindow = window.open('', '_blank');
    if (!documentWindow) {
      setDocumentError('Allow pop-ups to open this document.');
      return;
    }
    documentWindow.opener = null;
    try {
      const response = await fetchWithAuth(url);
      if (!response.ok) {
        const detail = await response.json().catch(() => null);
        throw new Error(
          detail && typeof detail.detail === 'string'
            ? detail.detail
            : 'Could not open this document.',
        );
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      documentWindow.location.href = objectUrl;
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (openError) {
      documentWindow.close();
      setDocumentError(openError instanceof Error ? openError.message : 'Could not open this document.');
    }
  };

  return (
    <>
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 10000, animation: 'sp-fade-in 0.2s ease' }}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Shipment ${s.id} details`}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: '50vw',
          minWidth: 'min(100vw, 520px)',
          zIndex: 10001,
          background: 'var(--bg-card)',
          borderLeft: '1px solid var(--border)',
          boxShadow: '-12px 0 40px rgba(0,0,0,0.35)',
          display: 'flex',
          flexDirection: 'column',
          animation: 'sp-drawer-in 0.25s ease',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '1rem',
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: 'var(--font-size-section-heading)', fontWeight: 800, color: 'var(--text-primary)' }}>{s.supplier || 'Unspecified Supplier'}</h2>
              <span style={{ fontSize: 'var(--font-size-compact)', background: 'var(--accent-blue)', color: '#fff', padding: '2px 8px', borderRadius: 6, fontWeight: 700 }}>
                {isPreview ? `PREVIEW (${s.id})` : s.id}
              </span>
            </div>
            <div style={{ fontSize: 'var(--font-size-small)', color: 'var(--text-muted)', marginTop: 4 }}>
              {s.material || 'No Material Specified'} • {getModeLabel(s)}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {!isPreview && (
              <>
                <button
                  type="button"
                  onClick={onEdit}
                  style={{ ...rowButtonStyle, padding: '0.45rem 0.85rem', fontSize: 'var(--font-size-compact)', color: 'var(--text-primary)' }}
                >
                  <Pencil size={14} color="var(--accent-orange)" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={onDelete}
                  style={{
                    ...rowButtonStyle,
                    padding: '0.45rem 0.85rem',
                    fontSize: 'var(--font-size-compact)',
                    color: 'var(--accent-red)',
                    border: '1px solid var(--accent-red)',
                  }}
                >
                  <Trash2 size={14} color="var(--accent-red)" />
                  <span>Delete</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '0.4rem',
                cursor: 'pointer',
                color: 'var(--text-muted)',
                display: 'flex',
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <TrackingProgress shipment={s} />

          <DetailGroup title="Supplier & Purchase Order" completion={completeness.supplierPo}>
            <Detail label="Material ID">{s.materialId || 'IC'}</Detail>
            <Detail label="Supplier">{s.supplier || '-'}</Detail>
            <Detail label="Country of Origin">{s.country || '-'}</Detail>
            <Detail label="PO Number">{s.poNo || '-'}</Detail>
            <Detail label="PO Date">{formatDMY(s.poDate) || '-'}</Detail>
            <Detail label="Material">{s.material || '-'}</Detail>
          </DetailGroup>

          <DetailGroup title="Invoice" completion={completeness.invoice}>
            <Detail label="Invoice Number">{s.invoiceNo || '-'}</Detail>
            <Detail label="Invoice Date">{formatDMY(s.invoiceDate) || '-'}</Detail>
            {s.proformaInvoiceNo && (
              <>
                <Detail label="Proforma Invoice Number">{s.proformaInvoiceNo}</Detail>
                <Detail label="Proforma Invoice Date">{formatDMY(s.proformaInvoiceDate) || '-'}</Detail>
              </>
            )}
          </DetailGroup>

          <DetailGroup title="Shipping" completion={completeness.shipping}>
            <Detail label="Mode of Shipment">{getModeLabel(s)}</Detail>
            <Detail label="Port of Loading">{s.portOfLoading || '-'}</Detail>
            <Detail label="Port of Landing">{s.portOfLanding || '-'}</Detail>
            <Detail label="BL Number">{s.blNo || '-'}</Detail>
            <Detail label="BL Date">{formatDMY(s.blDate) || '-'}</Detail>
            <Detail label="MAWB">{s.mawb || '-'}</Detail>
            <Detail label="HAWB">{s.hawb || '-'}</Detail>
          </DetailGroup>

          <DetailGroup title="Customs" completion={completeness.customs}>
            <Detail label="Custom House Agent">{s.cha || '-'}</Detail>
            <Detail label="Document Status">{s.documentStatus}</Detail>
            <Detail label="BOE Number">{s.boeNo || '-'}</Detail>
            <Detail label="BOE Date">{formatDMY(s.boeDate) || '-'}</Detail>
          </DetailGroup>

          <DetailGroup title="Payment" completion={completeness.payment}>
            <Detail label="Payment Type">{s.paymentType}</Detail>
            <Detail label="Payment Terms">{getPaymentTermsLabel(s)}</Detail>
            <Detail label="PRW Status">
              <PaymentBadge status={s.paymentStatus} />
            </Detail>
            <Detail label="Bank Reference">{s.bankReferenceNo || '-'}</Detail>
            {period && due && (
              <Detail label={`${s.creditDaysFrom} → Due Date`} wide>
                <span>
                  {formatDMY(period.from)} → <strong>{formatDMY(due)}</strong>
                </span>
                {s.paymentStatus === 'NOT PAID' && daysLeft !== null && (
                  <span
                    style={{
                      marginLeft: 10,
                      fontSize: 'var(--font-size-compact)',
                      fontWeight: 700,
                      color: daysLeft < 0 ? 'var(--accent-red)' : daysLeft <= 7 ? 'var(--accent-orange)' : 'var(--accent-green)',
                    }}
                  >
                    {daysLeft < 0 ? `${Math.abs(daysLeft)} days overdue` : `${daysLeft} days left`}
                  </span>
                )}
              </Detail>
            )}
          </DetailGroup>

          <DetailGroup title="Material Status" completion={completeness.materialStatus}>
            <Detail label="Status">{s.materialStatus}</Detail>
            {s.materialStatus === 'Arrived' ? (
              <>
                <Detail label="Arrival Date">{formatDMY(s.arrivedDate) || '-'}</Detail>
                <Detail label="Warehouse Name">{s.warehouseName || '-'}</Detail>
              </>
            ) : (
              <Detail label="ETD / ETA" wide>
                <div>{formatEtdEta(s)}</div>
                <div style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: 'var(--font-size-compact)' }}>
                  {getDocumentRemark(s.documentStatus)}
                </div>
              </Detail>
            )}
            <Detail label="Lead Time">{s.leadTime} days</Detail>
            <Detail label="Entered On">{formatDMY(s.createdAt) || '-'}</Detail>
          </DetailGroup>

          <DetailGroup
            title="Documents & Attachments"
            completion={getCompleteness([attached.length > 0])}
          >
            <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {attached.length === 0 && <span style={{ color: 'var(--text-muted)' }}>No documents attached.</span>}

              {attached.map(({ label, doc }) => {
                const openable = doc && doc.url && doc.url !== '#';
                const chip = (
                  <span style={chipStyle}>
                    <FileText size={14} color="var(--accent-green)" />
                    <span>
                      {label}: {doc!.name}
                    </span>
                  </span>
                );
                return openable ? (
                  <a
                    key={label}
                    href={doc!.url}
                    onClick={(event) => void openDocument(event, doc!.url)}
                    style={{ textDecoration: 'none' }}
                  >
                    {chip}
                  </a>
                ) : (
                  <React.Fragment key={label}>{chip}</React.Fragment>
                );
              })}

            </div>
            {documentError && <div role="alert" style={{ gridColumn: '1 / -1', color: 'var(--accent-red)' }}>{documentError}</div>}
            {s.docsFolderPath && <Detail label="Stored folder">{s.docsFolderPath}</Detail>}
          </DetailGroup>
        </div>
      </aside>
    </>
  );
}

function TrackingProgress({ shipment }: { shipment: Shipment }) {
  const stages: { status: MaterialStatus; detail: string }[] = [
    { status: 'Pending Shipment', detail: shipment.portOfLoading || '—' },
    { status: 'In Transit', detail: getModeLabel(shipment) },
    { status: 'At Port', detail: shipment.portOfLanding || '—' },
    { status: 'Customs Clearance', detail: shipment.cha || '—' },
    { status: 'Arrived', detail: shipment.warehouseName || '—' },
  ];
  const currentIndex = stages.findIndex(({ status }) => status === shipment.materialStatus);

  return (
    <section
      aria-label="Shipment tracking progress"
      style={{
        padding: '1rem',
        border: '1px solid var(--border)',
        borderRadius: 10,
        background: 'var(--bg-secondary)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <span style={{ fontSize: 'var(--font-size-label)', fontWeight: 800, letterSpacing: '0.06em', color: 'var(--accent-blue)', textTransform: 'uppercase' }}>
          Tracking Status
        </span>
        <span style={{ fontSize: 'var(--font-size-compact)', fontWeight: 700, color: 'var(--text-primary)' }}>
          {shipment.materialStatus}
        </span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <ol style={{ display: 'flex', listStyle: 'none', margin: 0, padding: '0 0 2px', minWidth: 460 }}>
          {stages.map(({ status, detail }, index) => {
            const completed = index < currentIndex;
            const current = index === currentIndex;
            const color = completed ? 'var(--accent-green)' : current ? 'var(--accent-blue)' : 'var(--border)';

            return (
              <li
                key={status}
                aria-current={current ? 'step' : undefined}
                style={{ flex: 1, minWidth: 0, position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7 }}
              >
                {index < stages.length - 1 && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      top: 8,
                      left: '50%',
                      width: '100%',
                      height: 3,
                      background: index < currentIndex ? 'var(--accent-green)' : 'var(--border)',
                    }}
                  />
                )}
                <span
                  aria-hidden="true"
                  style={{
                    zIndex: 1,
                    width: 18,
                    height: 18,
                    boxSizing: 'border-box',
                    borderRadius: '50%',
                    border: `2px solid ${color}`,
                    background: completed || current ? color : 'var(--bg-card)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 'var(--font-size-micro)',
                    fontWeight: 800,
                  }}
                >
                  {completed ? '✓' : current ? index + 1 : ''}
                </span>
                <span
                  style={{
                    maxWidth: 86,
                    textAlign: 'center',
                    fontSize: 'var(--font-size-tiny)',
                    lineHeight: 1.25,
                    fontWeight: current || completed ? 700 : 500,
                    color: current ? 'var(--accent-blue)' : completed ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  {status}
                </span>
                <span
                  title={detail}
                  style={{
                    maxWidth: 86,
                    textAlign: 'center',
                    fontSize: 'var(--font-size-tiny)',
                    lineHeight: 1.25,
                    color: 'var(--text-secondary)',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {detail}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

type CompletionStatus = 'complete' | 'partial' | 'incomplete';
type Completion = { status: CompletionStatus; filled: number; total: number };

function isFilled(value: unknown): boolean {
  if (value === null || value === undefined || value === false) return false;
  const text = String(value).trim();
  return Boolean(text) && !['-', '?', 'BL-PENDING', 'BOE-PENDING'].includes(text.toUpperCase());
}

function getCompleteness(values: unknown[]): Completion {
  const filled = values.filter(isFilled).length;
  const total = values.length;
  const status: CompletionStatus = filled === total
    ? 'complete'
    : filled <= 1
      ? 'incomplete'
      : 'partial';
  return { status, filled, total };
}

function documentValues(value: string | undefined): string[] {
  return value ? value.split('_').map((part) => part.trim()) : [];
}

function addDocumentCompleteness(values: unknown[], numbers: string | undefined, dates: string | undefined, required: boolean) {
  const numberValues = documentValues(numbers);
  const dateValues = documentValues(dates);
  if (!required && !numberValues.some(isFilled) && !dateValues.some(isFilled)) return;
  const count = Math.max(required ? 1 : 0, numberValues.length, dateValues.length);
  for (let index = 0; index < count; index += 1) {
    values.push(numberValues[index] ?? '');
    values.push(dateValues[index] ?? '');
  }
}

function getShipmentCompleteness(shipment: Shipment) {
  const supplierPoValues: unknown[] = [
    shipment.supplier,
    shipment.country,
    shipment.material,
  ];
  addDocumentCompleteness(supplierPoValues, shipment.poNo, shipment.poDate, false);

  const invoiceValues: unknown[] = [];
  addDocumentCompleteness(invoiceValues, shipment.invoiceNo, shipment.invoiceDate, false);
  const paymentTerms = getPaymentTermsLabel(shipment);
  addDocumentCompleteness(
    invoiceValues,
    shipment.proformaInvoiceNo,
    shipment.proformaInvoiceDate,
    hasProformaInvoiceTerm(paymentTerms),
  );

  const shippingValues: unknown[] = [
    shipment.modeOfShipment,
    shipment.portOfLoading,
    shipment.portOfLanding,
  ];
  addDocumentCompleteness(shippingValues, shipment.blNo, shipment.blDate, false);
  if (isFilled(shipment.mawb)) shippingValues.push(shipment.mawb);
  if (isFilled(shipment.hawb)) shippingValues.push(shipment.hawb);

  const customsValues: unknown[] = [shipment.cha, shipment.documentStatus];
  addDocumentCompleteness(customsValues, shipment.boeNo, shipment.boeDate, false);

  const paymentValues: unknown[] = [
    shipment.paymentType,
    paymentTerms,
    shipment.paymentStatus,
  ];
  if (shipment.paymentType === 'LC') paymentValues.push(shipment.bankReferenceNo);

  const materialValues: unknown[] = [shipment.materialStatus];
  if (shipment.materialStatus === 'Arrived') {
    materialValues.push(shipment.arrivedDate, shipment.warehouseName);
  } else {
    materialValues.push(shipment.etd, shipment.eta);
  }

  const sections = {
    supplierPo: getCompleteness(supplierPoValues),
    invoice: getCompleteness(invoiceValues),
    shipping: getCompleteness(shippingValues),
    customs: getCompleteness(customsValues),
    payment: getCompleteness(paymentValues),
    materialStatus: getCompleteness(materialValues),
  };
  const overall = getCompleteness(
    Object.values(sections).flatMap(({ filled, total }) => [
      ...Array.from({ length: filled }, () => true),
      ...Array.from({ length: total - filled }, () => false),
    ]),
  );
  return { ...sections, overall };
}

function CompletenessIndicator({ completion, compact = false }: { completion: Completion; compact?: boolean }) {
  const config = {
    complete: { label: 'Complete', color: 'var(--accent-green)', Icon: CheckCircle2 },
    partial: { label: 'Partially complete', color: 'var(--accent-orange)', Icon: AlertTriangle },
    incomplete: { label: 'Missing details', color: 'var(--accent-red)', Icon: CircleX },
  }[completion.status];
  const { Icon } = config;

  return (
    <span
      title={`${config.label}: ${completion.filled} of ${completion.total} details filled`}
      aria-label={`${config.label}: ${completion.filled} of ${completion.total} details filled`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        color: config.color,
        fontSize: compact ? 'var(--font-size-tiny)' : 'var(--font-size-compact)',
        fontWeight: 700,
      }}
    >
      <Icon size={compact ? 13 : 16} strokeWidth={2.5} />
      <span>{compact ? `${completion.filled}/${completion.total}` : config.label}</span>
    </span>
  );
}

function DetailGroup({
  title,
  completion,
  children,
}: {
  title: string;
  completion: Completion;
  children: React.ReactNode;
}) {
  const statusColor = {
    complete: 'var(--accent-green)',
    partial: 'var(--accent-orange)',
    incomplete: 'var(--accent-red)',
  }[completion.status];

  return (
    <section style={{ borderLeft: `3px solid ${statusColor}`, borderRadius: '2px 0 0 2px', paddingLeft: 12 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--font-size-label)',
          fontWeight: 800,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          paddingBottom: 6,
          marginBottom: 10,
          borderBottom: '1px solid var(--border)',
        }}
      >
        <CompletenessIndicator completion={completion} />
        <span style={{ color: 'var(--accent-blue)' }}>{title}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem 1rem' }}>{children}</div>
    </section>
  );
}

function Detail({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div style={wide ? { gridColumn: '1 / -1' } : undefined}>
      <div style={{ ...labelStyle, marginBottom: 2 }}>{label}</div>
      <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: 'var(--font-size-body-compact)', wordBreak: 'break-word' }}>{children}</div>
    </div>
  );
}

function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  accentColor = 'var(--accent-blue)',
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  accentColor?: string;
}) {
  return (
    <div
      onClick={onCancel}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
        zIndex: 10200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        animation: 'sp-fade-in 0.15s ease',
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="card"
        style={{ maxWidth: 440, width: '100%', padding: '1.5rem', background: 'var(--bg-card)', borderRadius: 12 }}
      >
        <div style={{ display: 'flex', gap: '0.85rem' }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: `${accentColor}20`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Save size={18} color={accentColor} />
          </div>
          <div>
            <div style={{ fontSize: 'var(--font-size-heading)', fontWeight: 800, color: 'var(--text-primary)' }}>{title}</div>
            <div style={{ marginTop: 6, fontSize: 'var(--font-size-body-compact)', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{message}</div>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '1.25rem' }}>
          <button type="button" onClick={onCancel} style={ghostButtonStyle} autoFocus>
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{
              padding: '0.65rem 1.25rem',
              borderRadius: 8,
              background: accentColor,
              border: 'none',
              color: '#fff',
              fontSize: 'var(--font-size-body)',
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function Section({
  icon,
  tint,
  title,
  delay,
  children,
}: {
  icon: React.ReactNode;
  tint: string;
  title: string;
  delay?: number;
  children: React.ReactNode;
}) {
  return (
    <div className={`card shipment-entry-section fade-up${delay ? ` delay-${delay}` : ''}`} style={{ padding: '1.25rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.625rem' }}>
        <div style={{ width: 32, height: 32, borderRadius: 8, background: tint, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</div>
        <div style={{ fontSize: 'var(--font-size-body-large)', fontWeight: 700, color: 'var(--text-primary)' }}>{title}</div>
      </div>
      {children}
    </div>
  );
}

function DocumentEntryFields({
  title,
  numberLabel,
  dateLabel,
  id,
  count,
  minimum,
  fullWidth = false,
  required = false,
  numberValues,
  dateValues,
  error,
  numberError,
  dateRequired,
  dateError,
  proformaRequired,
  proformaNumbers,
  proformaDates,
  proformaNumberError,
  proformaDateError,
  onCountChange,
  onNumberChange,
  onDateChange,
  onProformaNumberChange,
  onProformaDateChange,
}: {
  title: string;
  numberLabel: string;
  dateLabel: string;
  id: string;
  count: number;
  minimum: number;
  fullWidth?: boolean;
  required?: boolean;
  numberValues: string[];
  dateValues: string[];
  error?: string;
  numberError?: string;
  dateRequired: boolean;
  dateError?: string;
  proformaRequired?: boolean;
  proformaNumbers?: string[];
  proformaDates?: string[];
  proformaNumberError?: string;
  proformaDateError?: string;
  onCountChange?: (count: number) => void;
  onNumberChange: (index: number, value: string) => void;
  onDateChange: (index: number, value: string) => void;
  onProformaNumberChange?: (index: number, value: string) => void;
  onProformaDateChange?: (index: number, value: string) => void;
}) {
  const maxNumberLength = numberLabel === 'BOE number' ? 40 : 80;
  const hasProformaFields = proformaNumbers && proformaDates && onProformaNumberChange && onProformaDateChange;

  return (
    <Field
      label={title}
      required={required}
      id={id}
      error={error}
      span={fullWidth || count > 1}
      labelStyleOverride={documentEntryLabelStyle}
    >
      {onCountChange && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <button
            type="button"
            onClick={() => onCountChange(count + 1)}
            disabled={count >= 255}
            aria-label={`Add ${numberLabel.toLowerCase()}`}
            style={documentCountButtonStyle}
          >
            <Plus size={14} />
            Add {numberLabel.replace(' number', '')}
          </button>
          {count > minimum && (
            <button
              type="button"
              onClick={() => onCountChange(count - 1)}
              aria-label={`Remove last ${numberLabel.toLowerCase()}`}
              style={{ ...documentCountButtonStyle, color: 'var(--text-secondary)' }}
            >
              <X size={12} />
              Remove last
            </button>
          )}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
        {numberValues.map((number, index) => (
          <div
            key={`${id}-row-${index}`}
            style={{
              display: 'grid',
              gridTemplateColumns: hasProformaFields ? 'repeat(auto-fit, minmax(280px, 1fr))' : '1fr',
              gap: '12px',
              padding: '10px',
              background: 'var(--bg-card)',
              borderRadius: '8px',
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px 12px', width: '100%' }}>
              <label style={documentEntryLabelStyle}>
                {numberLabel} {index + 1}{required && <span style={{ color: 'var(--accent-red)' }}> *</span>}
                <input
                  type="text"
                  maxLength={maxNumberLength}
                  placeholder={`Enter ${numberLabel.toLowerCase()}`}
                  value={number}
                  aria-invalid={Boolean(numberError)}
                  onChange={(event) => onNumberChange(index, event.target.value)}
                  className="document-entry-input"
                  style={withError(documentEntryInputStyle, numberError)}
                />
              </label>

              <label style={documentEntryLabelStyle}>
                {dateLabel} {index + 1}{dateRequired && <span style={{ color: 'var(--accent-red)' }}> *</span>}
                <input
                  type="date"
                  value={dateValues[index] ?? ''}
                  aria-invalid={Boolean(dateError)}
                  onChange={(event) => onDateChange(index, event.target.value)}
                  className="document-entry-input"
                  style={withError(documentEntryInputStyle, dateError)}
                />
              </label>
            </div>

            {hasProformaFields && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px 12px', width: '100%' }}>
                <label style={documentEntryLabelStyle}>
                  Proforma Invoice Number {index + 1}{proformaRequired && <span style={{ color: 'var(--accent-red)' }}> *</span>}
                  <input
                    type="text"
                    maxLength={maxNumberLength}
                    placeholder="Enter proforma invoice number"
                    value={proformaNumbers[index] ?? ''}
                    aria-invalid={Boolean(proformaNumberError)}
                    onChange={(event) => onProformaNumberChange(index, event.target.value)}
                    className="document-entry-input"
                    style={withError(documentEntryInputStyle, proformaNumberError)}
                  />
                </label>

                <label style={documentEntryLabelStyle}>
                  Proforma Invoice Date {index + 1}{proformaRequired && <span style={{ color: 'var(--accent-red)' }}> *</span>}
                  <input
                    type="date"
                    value={proformaDates[index] ?? ''}
                    aria-invalid={Boolean(proformaDateError)}
                    onChange={(event) => onProformaDateChange(index, event.target.value)}
                    className="document-entry-input"
                    style={withError(documentEntryInputStyle, proformaDateError)}
                  />
                </label>
              </div>
            )}
          </div>
        ))}
      </div>
    </Field>
  );
}

function Field({
  label,
  required,
  error,
  id,
  span,
  labelStyleOverride,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  id?: string;
  span?: boolean;
  labelStyleOverride?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <div id={id ? `field-${id}` : undefined} data-error={error ? 'true' : undefined} style={span ? { gridColumn: '1 / -1' } : undefined}>
      <label style={labelStyleOverride ?? labelStyle}>
        {label}
        {required && <span style={{ color: 'var(--accent-red)' }}> *</span>}
      </label>
      {children}
      {error && <div style={errorTextStyle}>{error}</div>}
    </div>
  );
}

function DateField({
  value,
  onChange,
  invalid,
  allowMultiple = false,
}: {
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  allowMultiple?: boolean;
}) {
  return (
    <div style={{ position: 'relative' }}>
      <input
        type={allowMultiple ? 'text' : 'date'}
        placeholder={allowMultiple ? 'YYYY-MM-DD or YYYY-MM-DD_YYYY-MM-DD' : undefined}
        autoComplete={allowMultiple ? 'off' : undefined}
        className="sp-date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={withError({ ...inputStyle, paddingRight: '2.6rem' }, invalid ? 'x' : undefined)}
      />
      {!allowMultiple && <Calendar
        size={16}
        aria-hidden="true"
        style={{
          position: 'absolute',
          right: '0.85rem',
          top: '50%',
          transform: 'translateY(-50%)',
          pointerEvents: 'none',
          color: 'var(--text-secondary)',
        }}
      />}
    </div>
  );
}

function InfoBox({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        padding: '0.75rem 1rem',
        borderRadius: 8,
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border)',
        borderLeft: '4px solid var(--accent-blue)',
      }}
    >
      {children}
    </div>
  );
}

function ModeIcon({ mode, size }: { mode: ShipmentMode; size: number }) {
  const color = mode.toLowerCase().includes('sea')
    ? 'var(--accent-blue)'
    : mode.toLowerCase().includes('air')
      ? 'var(--accent-teal)'
      : 'var(--accent-purple)';
  return <Navigation size={size} color={color} />;
}

function creditBasisLabel(
  basis: string,
): 'Invoice Date' | 'BL Date' | 'PO Date' | 'Proforma Invoice Date' | null {
  const labels: Record<string, 'Invoice Date' | 'BL Date' | 'PO Date' | 'Proforma Invoice Date'> = {
    INVOICE_DATE: 'Invoice Date',
    BL_DATE: 'BL Date',
    PO_DATE: 'PO Date',
    PROFORMA_INVOICE_DATE: 'Proforma Invoice Date',
  };
  return labels[basis] ?? null;
}

function MasterSetupLink({ masterType }: { masterType: MasterType }) {
  return (
    <Link href={MASTER_PATHS[masterType]} style={{
      display: 'inline-block', marginTop: 4, color: 'var(--accent-blue)',
      fontSize: 'var(--font-size-compact)', fontWeight: 650, textDecoration: 'none',
    }}>
      Add {MASTER_LABELS[masterType]} master values
    </Link>
  );
}

function PaymentBadge({ status }: { status: PaymentStatus }) {
  const color = status === 'PAID'
    ? 'var(--accent-green)'
    : status === 'NOT PAID'
      ? 'var(--accent-red)'
      : status === 'ADVANCE'
        ? 'var(--accent-blue)'
        : status === '2 WAY'
          ? 'var(--accent-purple)'
          : status === 'SR DATE'
            ? 'var(--accent-teal)'
            : 'var(--accent-orange)';
  const bg = status === 'PAID'
    ? 'rgba(16,185,129,0.18)'
    : status === 'NOT PAID'
      ? 'rgba(239,68,68,0.18)'
      : status === 'ADVANCE'
        ? 'rgba(59,130,246,0.18)'
        : status === '2 WAY'
          ? 'rgba(139,92,246,0.18)'
          : status === 'SR DATE'
            ? 'rgba(6,182,212,0.18)'
            : 'rgba(245,158,11,0.18)';
  return (
    <span style={{ fontSize: 'var(--font-size-tiny)', fontWeight: 800, padding: '2px 8px', borderRadius: 12, background: bg, color }}>
      {status}
    </span>
  );
}

function FileUploadZone({
  docName,
  onFileChange,
  placeholder,
}: {
  docName: string;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder: string;
}) {
  return (
    <label
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.625rem',
        padding: '0.55rem 0.85rem',
        background: 'var(--bg-secondary)',
        border: docName ? '1px solid var(--accent-green)' : '1px dashed var(--border)',
        borderRadius: 8,
        cursor: 'pointer',
        transition: 'border-color 0.15s ease',
        overflow: 'hidden',
      }}
    >
      <input type="file" onChange={onFileChange} style={{ display: 'none' }} />
      {docName ? (
        <>
          <FileText size={16} color="var(--accent-green)" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 'var(--font-size-compact)', color: 'var(--accent-green)', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {docName}
          </span>
        </>
      ) : (
        <>
          <UploadCloud size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 'var(--font-size-compact)', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {placeholder}
          </span>
        </>
      )}
    </label>
  );
}

const PAGE_CSS = `
.sp-date { position: relative; }
.sp-date::-webkit-calendar-picker-indicator {
  position: absolute; top: 0; left: 0; right: 0; bottom: 0;
  width: auto; height: auto; margin: 0; padding: 0;
  opacity: 0; cursor: pointer;
}
@keyframes sp-drawer-in { from { transform: translateX(100%); } to { transform: translateX(0); } }
@keyframes sp-fade-in { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  @keyframes sp-drawer-in { from { opacity: 0; } to { opacity: 1; } }
}
`;

const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
  gap: '1rem',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 'var(--font-size-label)',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--text-heading)',
  marginBottom: '0.35rem',
};

const documentEntryLabelStyle: React.CSSProperties = {
  ...labelStyle,
  color: 'var(--text-secondary)',
  letterSpacing: '0.02em',
  marginBottom: 0,
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.6rem 0.85rem',
  background: 'var(--bg-secondary)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  fontSize: 'var(--font-size-body)',
  color: 'var(--text-primary)',
  outline: 'none',
  fontFamily: 'inherit',
  boxSizing: 'border-box',
};

const documentEntryInputStyle: React.CSSProperties = {
  ...inputStyle,
  minHeight: 38,
  padding: '0.5rem 0.65rem',
  background: 'var(--bg-card)',
  color: 'var(--text-primary)',
  fontWeight: 500,
};

const documentCountButtonStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '0.35rem 0.55rem',
  border: '1px solid var(--border)',
  borderRadius: 6,
  background: 'var(--bg-card)',
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-compact)',
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const selectStyle: React.CSSProperties = { ...inputStyle, cursor: 'pointer' };

const filterSelectStyle: React.CSSProperties = {
  ...selectStyle,
  padding: '0.4rem 0.6rem',
  fontSize: 'var(--font-size-compact)',
};

function withError(base: React.CSSProperties, error?: string): React.CSSProperties {
  return error ? { ...base, border: '1px solid var(--accent-red)' } : base;
}

const errorTextStyle: React.CSSProperties = {
  marginTop: 4,
  fontSize: 'var(--font-size-compact)',
  fontWeight: 600,
  color: 'var(--accent-red)',
};

const hintStyle: React.CSSProperties = {
  marginTop: 4,
  fontSize: 'var(--font-size-compact)',
  color: 'var(--text-muted)',
};

const ghostButtonStyle: React.CSSProperties = {
  padding: '0.65rem 1.25rem',
  borderRadius: 8,
  background: 'transparent',
  border: '1px solid var(--border)',
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-body)',
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const rowButtonStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '0.3rem 0.6rem',
  borderRadius: 6,
  background: 'var(--bg-card)',
  border: '1px solid var(--border)',
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-tiny)',
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const chipStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '0.4rem 0.7rem',
  borderRadius: 8,
  background: 'var(--bg-secondary)',
  border: '1px solid var(--border)',
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-compact)',
  fontWeight: 600,
};

const stickyHeaderStyle: React.CSSProperties = {
  position: 'sticky',
  top: 0,
  zIndex: 10,
  background: 'var(--bg-secondary)',
  borderBottom: '2px solid var(--border)',
  padding: '0.65rem 0.85rem',
  fontSize: 'var(--font-size-label)',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--text-muted)',
  whiteSpace: 'nowrap',
  verticalAlign: 'top',
};

const stickyHeaderStyleLeft: React.CSSProperties = {
  ...stickyHeaderStyle,
  left: 0,
  zIndex: 11,
  boxShadow: '2px 0 5px rgba(0,0,0,0.05)',
};

const stickyHeaderStyleRight: React.CSSProperties = {
  ...stickyHeaderStyle,
  right: 0,
  zIndex: 11,
  boxShadow: '-2px 0 5px rgba(0,0,0,0.05)',
};

const headerInputStyle: React.CSSProperties = {
  width: '100%',
  marginTop: '6px',
  padding: '0.25rem 0.4rem',
  background: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: '4px',
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-tiny)',
  outline: 'none',
  fontWeight: 400,
  textTransform: 'none',
};