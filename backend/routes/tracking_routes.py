# backend/routes/tracking_routes.py  (replace the whole file)
from datetime import date

from fastapi import APIRouter, Depends, HTTPException

from config.db_config import get_connection
from config.settings import DB_TABLES, MASTER_DB, MASTER_TABLES, REGISTER_TABLES
from utils.auth_helper import get_current_user
from utils.payment_terms import LABELS, due_date, from_master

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
            f"SELECT ShipmentNo, Category, Material, Status FROM `{t['Shipment']}` WHERE isActive = 1")}
        scr_rates: dict[str, dict[str, float]] = {}
        for sr in fetch(f"SELECT ShipmentNo, CurrencyCode, RateINR FROM `{DB_TABLES['register_shipment_currency']}`"):
            if sr.get("RateINR") is not None and float(sr["RateINR"]) > 0:
                scr_rates.setdefault(sr["ShipmentNo"], {})[str(sr["CurrencyCode"]).strip().upper()] = float(sr["RateINR"])
        pos = fetch(f"SELECT * FROM `{t['PurchaseOrder']}` ORDER BY Id")
        child = {}
        for name in ("ProformaInvoice", "CommercialInvoice", "Transport", "BillOfEntry", "BankDetails", "CHAAgent"):
            for row in fetch(f"SELECT * FROM `{t[name]}` ORDER BY Id"):
                child.setdefault((name, row["ShipmentNo"]), []).append(row)
        terms = {r["Name"].strip().lower(): r for r in fetch(
            f"SELECT * FROM `{MASTER_TABLES['payment-terms']['table']}`")}
        currency_rates = {
            str(r["Name"]).strip().upper(): float(r["RateINR"])
            for r in fetch(f"SELECT Name, RateINR FROM `{MASTER_TABLES['currencies']['table']}` WHERE IsActive = 1")
            if r.get("RateINR") is not None
        }
    finally:
        conn.close()

    po_count = {}
    for p in pos:
        po_count[p["ShipmentNo"]] = po_count.get(p["ShipmentNo"], 0) + 1

    today, items = date.today(), []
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

        def text(name, *cols):
            found = []
            for r in rows(name):
                v = next((r[c] for c in cols if r.get(c)), None)
                if v and str(v) not in found:
                    found.append(str(v))
            return ", ".join(found)

        term = p.get("PaymentTerms")
        rule = from_master(terms.get((term or "").strip().lower()), term)
        category = rule[0]
        due = due_date(
            rule,
            delivery=p.get("DeliveryDateETD") or p.get("ExpectedDateETA"),
            pi=first("ProformaInvoice", "ProformaInvoiceDate"),
            invoice=first("CommercialInvoice", "CommercialInvoiceDate"),
            bl=first("Transport", "BLDate", "BL_MAWBDate"),
            boe=first("BillOfEntry", "BOEDate"),
        )
        pi_term = category == "AGAINST_PI" or rule[2] == "PI"
        paid = (p.get("PaymentStatus") == "Paid"
                or first("BankDetails", "RemittanceDate") is not None
                or (pi_term and any(r.get("IsPaymentCompleted") for r in rows("ProformaInvoice"))))
        if category == "NO_PAYMENT" or p.get("PaymentStatus") == "Sample":
            state = "NOT_REQUIRED"
        elif paid:
            state = "PAID"
        elif due and due < today:
            state = "OVERDUE"
        else:
            state = "PENDING"

        s = shipments[no]
        ship_rates = scr_rates.get(no, {})

        currency = (p.get("POCurrency") or "").upper()
        rate = 1 if currency == "INR" else (p.get("ExchangeRate") or ship_rates.get(currency) or currency_rates.get(currency))
        value = p.get("TotalPOValue")

        items.append({
            "shipmentNo": no, "poNumber": p.get("PONumber"),
            "supplier": p.get("VendorName"),
            "material": s.get("Material"), "materialId": s.get("Category"), "status": s.get("Status"),
            "country": p.get("CountryOfOrigin"), "poDate": p.get("POCreatedDate"),
            "cha": text("CHAAgent", "CHAAgentName"),
            "invoiceNo": text("CommercialInvoice", "CommercialInvoiceNo"),
            "invoiceDate": first("CommercialInvoice", "CommercialInvoiceDate"),
            "proformaInvoiceNo": text("ProformaInvoice", "ProformaInvoiceNo"),
            "proformaInvoiceDate": first("ProformaInvoice", "ProformaInvoiceDate"),
            "blNo": text("Transport", "BLNo", "BL_MAWBNo"),
            "blDate": first("Transport", "BLDate", "BL_MAWBDate"),
            "modeOfShipment": text("Transport", "ShipmentMode"),
            "portOfLoading": text("Transport", "PortOfDispatch"),
            "portOfLanding": text("Transport", "PortOfDelivery"),
            "etd": p.get("DeliveryDateETD"), "eta": p.get("ExpectedDateETA"),
            "boeNo": text("BillOfEntry", "BOENumber"), "boeDate": first("BillOfEntry", "BOEDate"),
            "bankReferenceNo": text("BankDetails", "RemittanceNo"),
            "paymentStatus": "2 Way" if category == "TWO_WAY" else p.get("PaymentStatus"),
            "term": term, "category": category, "categoryLabel": LABELS[category],
            "dueDate": due, "daysLeft": (due - today).days if due else None,
            "payment": state, "value": value, "currency": currency,
            "valueINR": round(float(value) * float(rate), 2) if value is not None and rate else None,
        })
    return {"items": items}