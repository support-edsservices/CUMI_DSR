from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from config.db_config import get_connection
from config.settings import MASTER_DB, MASTER_TABLES, REGISTER_TABLES
from utils.auth_helper import get_current_user
from utils.payment_terms import LABELS, classify, due_date
from utils.roles import require_writer

router = APIRouter(prefix="/api/tracking", tags=["Tracking"])


def _open():
    conn = get_connection(MASTER_DB)
    if conn is None:
        raise HTTPException(503, "Unable to connect to the database")
    return conn


@router.get("")
def tracking(_user: dict = Depends(get_current_user)):
    t = {k: v["table"] for k, v in REGISTER_TABLES.items()}
    conn = _open()
    try:
        cur = conn.cursor(dictionary=True)

        def fetch(sql):
            cur.execute(sql)
            return cur.fetchall()

        shipments = {s["ShipmentNo"]: s for s in fetch(
            f"SELECT ShipmentNo, Category, Supplier, Material, Status FROM `{t['Shipment']}` WHERE isActive = 1")}
        pos = fetch(f"SELECT * FROM `{t['PurchaseOrder']}` ORDER BY Id")
        child = {}
        for name in ("ProformaInvoice", "CommercialInvoice", "Transport", "BillOfEntry", "BankDetails", "CHAAgent"):
            for row in fetch(f"SELECT * FROM `{t[name]}` ORDER BY Id"):
                child.setdefault((name, row["ShipmentNo"]), []).append(row)
        currency_table = MASTER_TABLES["currencies"]["table"]
        rates = {r["Name"]: r["RateToINR"] for r in fetch(
            f"SELECT Name, RateToINR FROM `{currency_table}` WHERE IsActive = 1")}
    finally:
        conn.close()

    po_count = {}
    for p in pos:
        po_count[p["ShipmentNo"]] = po_count.get(p["ShipmentNo"], 0) + 1

    today, items, used = date.today(), [], set()
    for p in [*pos, *({"ShipmentNo": n} for n in shipments if n not in po_count)]:
        no = p["ShipmentNo"]
        if no not in shipments:
            continue

        def rows(name):
            return [r for r in child.get((name, no), [])
                    if (r.get("PO_No") and r["PO_No"] == p.get("PONumber"))
                    or (not r.get("PO_No") and po_count.get(no, 0) <= 1)]

        def first(name, *cols):
            found = [r[c] for r in rows(name) for c in cols if r.get(c)]
            return min(found) if found else None

        term = p.get("PaymentTerms")
        category = classify(term)[0]
        due = due_date(
            term,
            delivery=p.get("DeliveryDateETD") or p.get("ExpectedDateETA"),
            pi=first("ProformaInvoice", "ProformaInvoiceDate"),
            invoice=first("CommercialInvoice", "CommercialInvoiceDate"),
            bl=first("Transport", "BLDate", "BL_MAWBDate"),
            boe=first("BillOfEntry", "BOEDate"),
        )
        paid = (p.get("PaymentStatus") == "Paid"
                or first("BankDetails", "RemittanceDate") is not None
                or (category == "AGAINST_PI" and any(r.get("IsPaymentCompleted") for r in rows("ProformaInvoice"))))
        if category == "NO_PAYMENT" or p.get("PaymentStatus") == "Sample":
            state = "NOT_REQUIRED"
        elif paid:
            state = "PAID"
        elif due and due < today:
            state = "OVERDUE"
        else:
            state = "PENDING"

        currency = (p.get("POCurrency") or "").upper()
        rate = p.get("ExchangeRate") or (1 if currency == "INR" else rates.get(currency))
        value = p.get("TotalPOValue")
        used.add(currency)
        s = shipments[no]
        def text(name, *cols):
            found = []
            for r in rows(name):
                v = next((r[c] for c in cols if r.get(c)), None)
                if v and str(v) not in found:
                    found.append(str(v))
            return ", ".join(found)

        items.append({
            "country": p.get("CountryOfOrigin"), "materialId": s.get("Category"),
            "cha": text("CHAAgent", "CHAAgentName"), "poDate": p.get("POCreatedDate"),
            "invoiceNo": text("CommercialInvoice", "CommercialInvoiceNo"),
            "invoiceDate": first("CommercialInvoice", "CommercialInvoiceDate"),
            "proformaInvoiceNo": text("ProformaInvoice", "ProformaInvoiceNo"),
            "proformaInvoiceDate": first("ProformaInvoice", "ProformaInvoiceDate"),
            "blNo": text("Transport", "BLNo", "BL_MAWBNo"), "blDate": first("Transport", "BLDate", "BL_MAWBDate"),
            "modeOfShipment": text("Transport", "ShipmentMode"),
            "portOfLoading": text("Transport", "PortOfDispatch"), "portOfLanding": text("Transport", "PortOfDelivery"),
            "etd": p.get("DeliveryDateETD"), "eta": p.get("ExpectedDateETA"),
            "boeNo": text("BillOfEntry", "BOENumber"), "boeDate": first("BillOfEntry", "BOEDate"),
            "bankReferenceNo": text("BankDetails", "RemittanceNo"),
            "paymentStatus": p.get("PaymentStatus"),
            "shipmentNo": no, "poNumber": p.get("PONumber"),
            "supplier": p.get("VendorName") or s.get("Supplier"),
            "material": s.get("Material"), "status": s.get("Status"),
            "term": term, "category": category, "categoryLabel": LABELS[category],
            "dueDate": due, "daysLeft": (due - today).days if due else None,
            "payment": state, "value": value, "currency": currency,
            "valueINR": round(float(value) * float(rate), 2) if value is not None and rate else None,
        })
    return {"items": items, "rates": {c: rates.get(c) for c in sorted(used | set(rates)) if c and c != "INR"}}


class RateInput(BaseModel):
    rate: float = Field(gt=0, lt=1_000_000)


@router.put("/rates/{code}")
def set_rate(code: str, data: RateInput, _user: dict = Depends(require_writer)):
    conn = _open()
    try:
        cur = conn.cursor()
        cur.execute(f"UPDATE `{MASTER_TABLES['currencies']['table']}` SET RateToINR = %s WHERE Name = %s",
                    (data.rate, code.upper()))
        conn.commit()
        return {"code": code.upper(), "rate": data.rate}
    finally:
        conn.close()
