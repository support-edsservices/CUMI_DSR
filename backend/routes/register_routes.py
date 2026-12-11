# File: backend/routes/register_routes.py
import logging
from typing import Any

import mysql.connector
from fastapi import APIRouter, Depends, HTTPException

from config.db_config import get_connection
from config.settings import MASTER_DB
from routes.shipment_routes import require_writer
from utils.auth_helper import get_current_user

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/register", tags=["Import Register"])

# Only these table and column names ever reach SQL.
TABLES = {name: cols.split() for name, cols in {
    "Shipment": "Category Div Status",
    "PurchaseOrder": "PONumber POCreatedDate POAuthDate VendorCode VendorName TotalPOValue CountryOfOrigin POCurrency PaymentTerms IncoTerms DeliveryDateETD ExpectedDateETA",
    "ProformaInvoice": "ProformaInvoiceNo ProformaInvoiceDate ProformaInvoiceValue ProformaInvoiceCurrency IsPaymentCompleted",
    "CommercialInvoice": "CommercialInvoiceNo CommercialInvoiceDate CommercialInvoiceValue CommercialInvoiceCurrency DueDateOfPayment DueDays",
    "BillOfEntry": "BOENumber BOEDate DutyType DutyTypeDate CommunicateToAccounts CommunicatedDate DutyChallanNo DutyValue PaidDate Port BOECurrency BOEValue",
    "Transport": "BL_MAWBNo BL_MAWBDate HBL_HAWBNo HBL_HAWBDate ShipmentMode FreightForwarderName VesselFlightName Liner PortOfDispatch PortOfDelivery",
    "PaymentBank": "PaymentWorkflowNo PaymentWorkflowDate",
    "BankDetails": "BankAccNo IBANNo Swift BOAIdNo BOADate BOAValue BOACurrency RemittanceNo RemittanceDate RemittanceValue",
    "GRNDocuments": "GRNNumber GRNDate CargoClearanceNo CargoClearanceDate GRNValueInPOCurr SupplierOrigInvoiceReceipt SupplierCOAReceipt FTAApplicable FTAReceipt SupplierInvoiceReceivedDate CourierName CourierDocNumber CourierDocDate",
    "LetterOfCredit": "LCRequestDate LCDraftDate LCReleaseDate LCOpeningCharges AmendmentCharges",
    "Freight": "ImportFreightCharges",
    "EPCG": "EPCGNo EPCGDate EPCGValue UsageValue UsageDate",
    "ScripDetails": "ScripNo ScripValue ScripPort UsageDate UsageValue",
    "CHAAgent": "CHAAgentName CHAAgentVendorCode ClearingCharges DeliveryOrderCharges CFS_AAICharges ImportDutyCharges LocalTransportCharges Storage Demurrage Detention",
}.items()}
for cols in TABLES.values():
    cols.append("AttachmentLink")

Payload = dict[str, list[dict[str, Any]]]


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
    conn = _open()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute(f"""
            SELECT s.ShipmentNo, s.Category, s.`Div`, s.Status,
                   {_joined('PONumber', 'PurchaseOrder')} AS PONumbers,
                   {_joined('POCreatedDate', 'PurchaseOrder')} AS PODates,
                   {_joined('VendorName', 'PurchaseOrder')} AS VendorName,
                   {_joined('CountryOfOrigin', 'PurchaseOrder')} AS Country,
                   {_joined('PaymentTerms', 'PurchaseOrder')} AS PaymentTerms,
                   {_joined('CommercialInvoiceNo', 'CommercialInvoice')} AS InvoiceNos,
                   {_joined('CommercialInvoiceDate', 'CommercialInvoice')} AS InvoiceDates,
                   {_joined('ShipmentMode', 'Transport')} AS ShipmentMode,
                   {_joined('PortOfDispatch', 'Transport')} AS PortOfDispatch,
                   {_joined('BL_MAWBNo', 'Transport')} AS BLNos,
                   {_joined('BL_MAWBDate', 'Transport')} AS BLDates,
                   {_joined('BOENumber', 'BillOfEntry')} AS BOENos,
                   {_joined('BOEDate', 'BillOfEntry')} AS BOEDates,
                   {_joined('CHAAgentName', 'CHAAgent')} AS CHAName,
                   (SELECT MIN(POCreatedDate) FROM PurchaseOrder p WHERE p.ShipmentNo = s.ShipmentNo) AS FirstPODate,
                   (SELECT MIN(DueDateOfPayment) FROM CommercialInvoice c WHERE c.ShipmentNo = s.ShipmentNo) AS DueDate,
                   EXISTS(SELECT 1 FROM BankDetails b WHERE b.ShipmentNo = s.ShipmentNo AND b.RemittanceDate IS NOT NULL) AS Remitted
            FROM Shipment s WHERE s.isActive = 1 ORDER BY s.Id DESC
        """)
        return cur.fetchall()
    finally:
        conn.close()


@router.get("/{no:path}")
def get_register(no: str, _user: dict = Depends(get_current_user)):
    conn = _open()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute("SELECT 1 AS found FROM Shipment WHERE ShipmentNo = %s AND isActive = 1 LIMIT 1", (no,))
        if not cur.fetchall():
            raise HTTPException(404, "Shipment not found")
        result = {}
        for table, cols in TABLES.items():
            names = cols + (["ShipmentNo"] if table == "Shipment" else [])
            select = ", ".join(f"`{c}`" for c in names)
            cur.execute(f"SELECT {select} FROM `{table}` WHERE ShipmentNo = %s ORDER BY Id", (no,))
            result[table] = cur.fetchall()
        return result
    finally:
        conn.close()


def _save(data: Payload, existing: str | None):
    head = (data.get("Shipment") or [{}])[0]
    no = existing or str(head.get("ShipmentNo") or "").strip()
    if not no or len(no) > 30:
        raise HTTPException(422, "Shipment no is required (up to 30 characters)")
    conn = _open()
    try:
        cur = conn.cursor()
        cur.execute("SELECT isActive FROM Shipment WHERE ShipmentNo = %s LIMIT 1 FOR UPDATE", (no,))
        found = cur.fetchone()
        if existing and (not found or not found[0]):
            raise HTTPException(404, "Shipment not found")
        if not existing and found is not None:
            raise HTTPException(409, f"Shipment {no} already exists")
        for table, cols in TABLES.items():
            if existing and table == "Shipment":
                # update in place so Id and isActive stay as they are
                values = {c: head.get(c) or None for c in cols}
                values["Status"] = values["Status"] or "Pending Shipment"
                sets = ", ".join(f"`{c}` = %s" for c in values)
                cur.execute(f"UPDATE Shipment SET {sets} WHERE ShipmentNo = %s", [*values.values(), no])
                continue
            if existing:
                cur.execute(f"DELETE FROM `{table}` WHERE ShipmentNo = %s", (no,))
            rows = [head] if table == "Shipment" else data.get(table, [])
            for row in rows:
                values = {c: row[c] for c in cols if row.get(c) not in (None, "")}
                # skip blank rows, including an unticked "payment completed"
                if table != "Shipment" and all(k == "IsPaymentCompleted" and str(v) == "0" for k, v in values.items()):
                    continue
                values["ShipmentNo"] = no
                names = ", ".join(f"`{c}`" for c in values)
                marks = ", ".join(["%s"] * len(values))
                cur.execute(f"INSERT INTO `{table}` ({names}) VALUES ({marks})", list(values.values()))
        conn.commit()
        return {"ShipmentNo": no}
    except mysql.connector.Error as exc:
        conn.rollback()
        logger.error("Register save failed: %s", exc)
        raise HTTPException(400, "Could not save. Check number and date values and text length.")
    finally:
        conn.close()


@router.post("", status_code=201)
def create_register(data: Payload, _user: dict = Depends(require_writer)):
    return _save(data, None)


@router.put("/{no:path}")
def update_register(no: str, data: Payload, _user: dict = Depends(require_writer)):
    return _save(data, no)