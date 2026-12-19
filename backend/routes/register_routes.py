# File: backend/routes/register_routes.py
import logging
import re
import uuid
from pathlib import Path, PurePosixPath, PureWindowsPath
from typing import Any

import mysql.connector
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse

from config.db_config import get_connection
from config.settings import DB_TABLES, DOCS_ROOT, MASTER_DB, MASTER_TABLES, MAX_UPLOAD_BYTES, REGISTER_TABLES
from utils.auth_helper import get_current_user
from utils.roles import require_writer

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/register", tags=["Import Register"])

Payload = dict[str, list[dict[str, Any]]]


def _safe_register_path(rel_path: str) -> Path:
    relative = PurePosixPath(rel_path)
    if (
        relative.is_absolute()
        or not relative.parts
        or relative.parts[0] not in {"attachments", "register"}
        or any(part in {"", ".", ".."} for part in relative.parts)
    ):
        raise HTTPException(status_code=400, detail="Invalid attachment path")
    target = (DOCS_ROOT / Path(*relative.parts)).resolve()
    try:
        target.relative_to(DOCS_ROOT)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid attachment path") from exc
    return target


def _open():
    conn = get_connection(MASTER_DB)
    if conn is None:
        raise HTTPException(503, "Unable to connect to the database")
    return conn


def _joined(column: str, table: str) -> str:
    return (f"(SELECT GROUP_CONCAT(`{column}` ORDER BY Id SEPARATOR ', ') "
            f"FROM `{table}` t WHERE t.ShipmentNo = s.ShipmentNo)")


@router.get("")
def list_register(_user: dict = Depends(get_current_user)):
    shipment_tbl = DB_TABLES["register_shipment"]
    po_tbl = DB_TABLES["register_purchase_order"]
    ci_tbl = DB_TABLES["register_commercial_invoice"]
    transport_tbl = DB_TABLES["register_transport"]
    boe_tbl = DB_TABLES["register_bill_of_entry"]
    cha_tbl = DB_TABLES["register_cha_agent"]
    bank_tbl = DB_TABLES["register_bank_details"]
    scr_tbl = DB_TABLES["register_shipment_currency"]
    currency_tbl = MASTER_TABLES["currencies"]["table"]
    conn = _open()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute(f"""
            SELECT s.ShipmentNo, s.Category, s.`Div`, s.Material, s.Status,
                   {_joined('PONumber', po_tbl)} AS PONumbers,
                   {_joined('POCreatedDate', po_tbl)} AS PODates,
                   {_joined('VendorName', po_tbl)} AS VendorName,
                   {_joined('CountryOfOrigin', po_tbl)} AS Country,
                   {_joined('PaymentTerms', po_tbl)} AS PaymentTerms,
                   {_joined('PaymentStatus', po_tbl)} AS PaymentStatuses,
                   {_joined('CommercialInvoiceNo', ci_tbl)} AS InvoiceNos,
                   {_joined('CommercialInvoiceDate', ci_tbl)} AS InvoiceDates,
                   {_joined('ShipmentMode', transport_tbl)} AS ShipmentMode,
                   {_joined('PortOfDispatch', transport_tbl)} AS PortOfDispatch,
                   (SELECT GROUP_CONCAT(COALESCE(NULLIF(t.BLNo, ''), t.BL_MAWBNo) ORDER BY t.Id SEPARATOR ', ') FROM `{transport_tbl}` t WHERE t.ShipmentNo = s.ShipmentNo) AS BLNos,
                   (SELECT GROUP_CONCAT(COALESCE(t.BLDate, t.BL_MAWBDate) ORDER BY t.Id SEPARATOR ', ') FROM `{transport_tbl}` t WHERE t.ShipmentNo = s.ShipmentNo) AS BLDates,
                   {_joined('BOENumber', boe_tbl)} AS BOENos,
                   {_joined('BOEDate', boe_tbl)} AS BOEDates,
                   {_joined('CHAAgentName', cha_tbl)} AS CHAName,
                   (SELECT MIN(POCreatedDate) FROM `{po_tbl}` p WHERE p.ShipmentNo = s.ShipmentNo) AS FirstPODate,
                   (SELECT MIN(DueDateOfPayment) FROM `{ci_tbl}` c WHERE c.ShipmentNo = s.ShipmentNo) AS DueDate,
                   EXISTS(SELECT 1 FROM `{bank_tbl}` b WHERE b.ShipmentNo = s.ShipmentNo AND b.RemittanceDate IS NOT NULL) AS Remitted
            FROM `{shipment_tbl}` s WHERE s.isActive = 1 ORDER BY s.Id DESC
        """)
        rows = cur.fetchall()
        cur.execute(f"SELECT Name, RateINR FROM `{currency_tbl}` WHERE IsActive = 1")
        default_rates = {
            str(r["Name"]).strip().upper(): float(r["RateINR"])
            for r in cur.fetchall()
            if r.get("RateINR") is not None
        }
        cur.execute(f"SELECT ShipmentNo, CurrencyCode, RateINR FROM `{scr_tbl}`")
        rates_by_ship: dict[str, dict[str, float]] = {}
        for sr in cur.fetchall():
            if sr.get("RateINR") is not None and float(sr["RateINR"]) > 0:
                rates_by_ship.setdefault(sr["ShipmentNo"], {})[str(sr["CurrencyCode"]).strip().upper()] = float(sr["RateINR"])
        cur.execute(f"SELECT ShipmentNo, TotalPOValue, POCurrency, ExchangeRate FROM `{po_tbl}`")
        pos_by_ship: dict[str, list[dict[str, Any]]] = {}
        for po in cur.fetchall():
            pos_by_ship.setdefault(po["ShipmentNo"], []).append(po)
        for row in rows:
            ship_rates = rates_by_ship.get(row["ShipmentNo"], {})
            total_inr = 0.0
            has_val = False
            for po in pos_by_ship.get(row["ShipmentNo"], []):
                val = po.get("TotalPOValue")
                if val is None:
                    continue
                cur_code = str(po.get("POCurrency") or "").strip().upper()
                rate = 1.0 if cur_code == "INR" else (
                    float(po["ExchangeRate"]) if po.get("ExchangeRate") is not None
                    else ship_rates.get(cur_code) or default_rates.get(cur_code)
                )
                if rate:
                    total_inr += float(val) * float(rate)
                    has_val = True
            row["ValueINR"] = round(total_inr, 2) if has_val else None
        return rows
    finally:
        conn.close()


@router.post("/attachments", status_code=201)
async def upload_register_attachment(
    request: Request,
    section: str = Query(...),
    shipment_no: str = Query(default="general"),
    file: UploadFile = File(...),
    _user: dict = Depends(require_writer),
):
    if section not in REGISTER_TABLES:
        raise HTTPException(422, "Unsupported register section")
    raw_name = PureWindowsPath(PurePosixPath(file.filename or "document").name).name
    clean_name = re.sub(r"[^A-Za-z0-9._-]+", "_", re.sub(r"[\x00-\x1f\x7f]", "", raw_name)).strip("._")
    if not clean_name:
        clean_name = "document"
    clean_name = clean_name[:120]
    safe_no = re.sub(r"[^A-Za-z0-9_-]+", "_", (shipment_no or "").strip()).strip("_")[:30] or "general"

    content = await file.read(MAX_UPLOAD_BYTES + 1)
    if not content:
        raise HTTPException(422, "Uploaded file is empty")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"File exceeds the {MAX_UPLOAD_BYTES}-byte upload limit")

    rel_path = (PurePosixPath("attachments") / safe_no / f"{uuid.uuid4().hex}_{clean_name}").as_posix()
    target = _safe_register_path(rel_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("xb") as out:
        out.write(content)

    relative_url = f"/api/register/attachments/{rel_path}"
    absolute_url = f"{str(request.base_url).rstrip('/')}{relative_url}"
    return {
        "relativePath": rel_path,
        "url": relative_url,
        "absoluteUrl": absolute_url,
        "fileName": clean_name,
    }


@router.get("/attachments/{file_path:path}")
def download_register_attachment(file_path: str, _user: dict = Depends(get_current_user)):
    target = _safe_register_path(file_path)
    if not target.is_file():
        raise HTTPException(404, "Attachment not found")
    return FileResponse(target, filename=target.name, headers={"X-Content-Type-Options": "nosniff"})


@router.get("/{no:path}")
def get_register(no: str, _user: dict = Depends(get_current_user)):
    shipment_tbl = DB_TABLES["register_shipment"]
    conn = _open()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute(f"SELECT 1 AS found FROM `{shipment_tbl}` WHERE ShipmentNo = %s AND isActive = 1 LIMIT 1", (no,))
        if not cur.fetchall():
            raise HTTPException(404, "Shipment not found")
        result = {}
        for section, cfg in REGISTER_TABLES.items():
            table = cfg["table"]
            cols = cfg["columns"]
            names = [*cols, "ShipmentNo"] if section == "Shipment" else cols
            select = ", ".join(f"`{c}`" for c in names)
            cur.execute(f"SELECT {select} FROM `{table}` WHERE ShipmentNo = %s ORDER BY Id", (no,))
            result[section] = cur.fetchall()
        scr_tbl = DB_TABLES["register_shipment_currency"]
        cur.execute(f"SELECT CurrencyCode, RateINR FROM `{scr_tbl}` WHERE ShipmentNo = %s ORDER BY Id", (no,))
        result["ShipmentCurrencyRate"] = [
            {"CurrencyCode": r["CurrencyCode"], "RateINR": float(r["RateINR"])}
            for r in cur.fetchall()
        ]
        return result
    finally:
        conn.close()


_MASTER_FIELD_MAP: dict[str, list[tuple[str, str]]] = {
    "Shipment": [
        ("Div", "divisions"),
        ("Material", "materials"),
    ],
    "PurchaseOrder": [
        ("CountryOfOrigin", "countries"),
        ("POCurrency", "currencies"),
        ("PaymentTerms", "payment-terms"),
    ],
    "ProformaInvoice": [("ProformaInvoiceCurrency", "currencies")],
    "CommercialInvoice": [("CommercialInvoiceCurrency", "currencies")],
    "BillOfEntry": [("Port", "ports"), ("BOECurrency", "currencies")],
    "Transport": [
        ("FreightForwarderName", "freight-forwarders"),
        ("VesselFlightName", "vessels"),
        ("PortOfDispatch", "ports"),
        ("PortOfDelivery", "ports"),
    ],
    "BankDetails": [("BOACurrency", "currencies")],
    "ScripDetails": [("ScripPort", "ports")],
}


def _sync_masters(cur, data: Payload, actor: str | None) -> None:
    for section, mappings in _MASTER_FIELD_MAP.items():
        for row in data.get(section, []):
            for field, master_slug in mappings:
                val = str(row.get(field) or "").strip()
                if not val:
                    continue
                cfg = MASTER_TABLES[master_slug]
                if len(val) > int(cfg["max_length"]):
                    continue
                cur.execute(
                    f"INSERT IGNORE INTO `{cfg['table']}` (Name, CreatedBy) VALUES (%s, %s)",
                    (val, actor),
                )
    for section, name_field, code_field, master_slug in (
        ("PurchaseOrder", "VendorName", "VendorCode", "vendors"),
        ("CHAAgent", "CHAAgentName", "CHAAgentVendorCode", "cha-agents"),
    ):
        cfg = MASTER_TABLES[master_slug]
        for row in data.get(section, []):
            entry_name = str(row.get(name_field) or "").strip()
            if not entry_name or len(entry_name) > int(cfg["max_length"]):
                continue
            entry_code = str(row.get(code_field) or "").strip()[: int(cfg.get("code_max_length", 30))] or None
            cur.execute(
                f"INSERT IGNORE INTO `{cfg['table']}` (Code, Name, CreatedBy) VALUES (%s, %s, %s)",
                (entry_code, entry_name, actor),
            )


def _save(data: Payload, existing: str | None, actor: str | None = None):
    shipment_tbl = DB_TABLES["register_shipment"]
    head = (data.get("Shipment") or [{}])[0]
    no = existing or str(head.get("ShipmentNo") or "").strip()
    if not no or len(no) > 30:
        raise HTTPException(422, "Shipment no is required (up to 30 characters)")
    conn = _open()
    try:
        cur = conn.cursor()
        cur.execute(f"SELECT isActive FROM `{shipment_tbl}` WHERE ShipmentNo = %s LIMIT 1 FOR UPDATE", (no,))
        found = cur.fetchone()
        if existing and (not found or not found[0]):
            raise HTTPException(404, "Shipment not found")
        if not existing and found is not None:
            raise HTTPException(409, f"Shipment {no} already exists")
        po_numbers: dict[int, str] = {}
        # Process Shipment and PurchaseOrder first so PO_No is available for all child tables
        ordered_sections = [
            "Shipment",
            "PurchaseOrder",
            *[s for s in REGISTER_TABLES if s not in ("Shipment", "PurchaseOrder")],
        ]
        for section in ordered_sections:
            cfg = REGISTER_TABLES[section]
            table = cfg["table"]
            cols = cfg["columns"]
            if existing and section == "Shipment":
                # update in place so Id and isActive stay as they are
                values = {c: head.get(c) or None for c in cols}
                values["Status"] = values["Status"] or "Pending Shipment"
                sets = ", ".join(f"`{c}` = %s" for c in values)
                cur.execute(f"UPDATE `{table}` SET {sets} WHERE ShipmentNo = %s", [*values.values(), no])
                continue
            if existing:
                cur.execute(f"DELETE FROM `{table}` WHERE ShipmentNo = %s", (no,))
            rows = [head] if section == "Shipment" else data.get(section, [])
            for idx, row in enumerate(rows):
                values = {c: row[c] for c in cols if row.get(c) not in (None, "")}
                if section == "PurchaseOrder":
                    po_num = str(row.get("PONumber") or "").strip()
                    if po_num:
                        po_numbers[idx] = po_num
                elif section != "Shipment" and "PO_No" not in values:
                    po_idx = row.get("POIndex")
                    if po_idx is not None and str(po_idx).strip() != "":
                        try:
                            resolved_po_no = po_numbers.get(int(po_idx))
                            if resolved_po_no:
                                values["PO_No"] = resolved_po_no
                        except (TypeError, ValueError):
                            pass
                # skip blank rows, ignoring default flags and linkage keys
                if section != "Shipment":
                    meaningful = {
                        k: v for k, v in values.items()
                        if k != "PO_No" and not (k == "IsPaymentCompleted" and str(v) == "0")
                    }
                    if not meaningful:
                        continue
                values["ShipmentNo"] = no
                names = ", ".join(f"`{c}`" for c in values)
                marks = ", ".join(["%s"] * len(values))
                cur.execute(f"INSERT INTO `{table}` ({names}) VALUES ({marks})", list(values.values()))
        scr_tbl = DB_TABLES["register_shipment_currency"]
        if existing:
            cur.execute(f"DELETE FROM `{scr_tbl}` WHERE ShipmentNo = %s", (no,))
        for rate_row in data.get("ShipmentCurrencyRate", []):
            cur_code = str(rate_row.get("CurrencyCode") or "").strip().upper()[:3]
            raw_rate = rate_row.get("RateINR")
            if not cur_code or raw_rate in (None, ""):
                continue
            try:
                rate_val = float(raw_rate)
            except (TypeError, ValueError):
                continue
            if rate_val <= 0:
                continue
            cur.execute(
                f"INSERT INTO `{scr_tbl}` (ShipmentNo, CurrencyCode, RateINR) VALUES (%s, %s, %s) "
                f"ON DUPLICATE KEY UPDATE RateINR = VALUES(RateINR)",
                (no, cur_code, rate_val),
            )
        _sync_masters(cur, data, actor)
        conn.commit()
        return {"ShipmentNo": no}
    except mysql.connector.Error as exc:
        conn.rollback()
        logger.error("Register save failed: %s", exc)
        raise HTTPException(400, "Could not save. Check number and date values and text length.")
    finally:
        conn.close()


@router.post("", status_code=201)
def create_register(data: Payload, user: dict = Depends(require_writer)):
    actor = str(user.get("phone_number") or "")[:20] or None
    return _save(data, None, actor)


@router.put("/{no:path}")
def update_register(no: str, data: Payload, user: dict = Depends(require_writer)):
    actor = str(user.get("phone_number") or "")[:20] or None
    return _save(data, no, actor)