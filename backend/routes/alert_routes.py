# backend/routes/alert_routes.py
import re
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from config.db_config import get_connection
from config.settings import MASTER_DB
from routes.tracking_routes import tracking
from utils.auth_helper import get_current_user

router = APIRouter(prefix="/api/alerts", tags=["Alerts"])

PAYMENT_WINDOW = 7     # alert when payment is due within this many days
ARRIVAL_WINDOW = 3     # alert when ETA is within this many days
BOE_LEAD = 1           # BOE is due this many days before ETA
DELIVERED_WINDOW = 30  # ignore arrivals with an ETA older than this


class ReadInput(BaseModel):
    keys: list[str] = Field(..., max_length=2000)


def _date(value):
    return date.fromisoformat(value[:10]) if isinstance(value, str) and value else value or None


def _fmt(d: date) -> str:
    return d.strftime("%b %d, %Y")


def _plural(n: int) -> str:
    return f"{n} Day{'' if n == 1 else 's'}"


def build_alerts(items: list[dict]) -> list[dict]:
    today = date.today()
    alerts: dict[str, dict] = {}

    def add(key, category, kind, title, no, detail, priority):
        alerts[key] = {"key": key, "category": category, "kind": kind, "title": title,
                       "shipmentNo": no, "detail": detail, "priority": priority}

    for i in items:
        no, status, days = i["shipmentNo"], i.get("status"), i.get("daysLeft")
        eta = _date(i.get("eta"))
        port = i.get("portOfLanding") or "destination port"

        if i["payment"] in ("PENDING", "OVERDUE") and days is not None and days <= PAYMENT_WINDOW:
            if days < 0:
                title = f"Payment Overdue by {_plural(-days)}"
            else:
                title = "Payment Due Today" if days == 0 else f"Payment Due in {_plural(days)}"
            pct = re.match(r"\s*(\d+(?:\.\d+)?)%", i.get("term") or "")
            detail = f"{pct.group(1)}% payment pending" if pct else "Payment pending"
            if i.get("poNumber"):
                detail += f" (PO {i['poNumber']})"
            state = "overdue" if days < 0 else "due"
            add(f"pay:{no}:{i.get('poNumber')}:{i['dueDate']}:{state}",
                "payment", "payment", title, no, detail, "High")

        if status == "At Port":
            add(f"port:{no}", "shipment", "arrival", "Goods Arrival Alert", no,
                f"Arrived at {port}", "Info")
        elif status == "In Transit" and eta and 0 <= (eta - today).days <= ARRIVAL_WINDOW:
            add(f"eta:{no}:{eta}", "shipment", "arrival", "Goods Arrival Alert", no,
                f"Expected at {port} on {_fmt(eta)}", "Info")

        if status in ("In Transit", "At Port", "Customs Clearance") and eta and not i.get("boeNo"):
            due = eta - timedelta(days=BOE_LEAD)
            left = (due - today).days
            if left <= PAYMENT_WINDOW:
                add(f"boe:{no}:{due}", "others", "boe",
                    "BOE Filing Overdue" if left < 0 else "BOE Filing Due", no,
                    f"Due on {_fmt(due)}", "High" if left < 0 else "Medium")

        if status == "Arrived" and eta and (today - eta).days <= DELIVERED_WINDOW:
            add(f"done:{no}", "delivery", "delivered", "Delivery Completed", no,
                "Delivered successfully", "Success")

    return list(alerts.values())


def _open():
    conn = get_connection(MASTER_DB)
    if conn is None:
        raise HTTPException(503, "Unable to connect to the database")
    return conn


def _user_id(user: dict) -> str:
    return str(user.get("phone_number") or "")[:20]


@router.get("")
def list_alerts(user: dict = Depends(get_current_user)):
    alerts = build_alerts(tracking(user)["items"])
    conn = _open()
    try:
        cur = conn.cursor()
        if alerts:
            cur.executemany("INSERT IGNORE INTO AlertSeen (AlertKey) VALUES (%s)",
                            [(a["key"],) for a in alerts])
            conn.commit()
        cur.execute("SELECT AlertKey, FirstSeen FROM AlertSeen")
        seen = dict(cur.fetchall())
        cur.execute("SELECT AlertKey FROM AlertRead WHERE UserId = %s", (_user_id(user),))
        read = {row[0] for row in cur.fetchall()}
    finally:
        conn.close()

    for a in alerts:
        a["createdAt"] = seen[a["key"]].isoformat()
        a["read"] = a["key"] in read
    rank = {"High": 0, "Medium": 1, "Info": 2, "Success": 3}
    alerts.sort(key=lambda a: rank[a["priority"]])
    alerts.sort(key=lambda a: a["createdAt"], reverse=True)  # stable: priority breaks ties
    return {"items": alerts}


@router.post("/read")
def mark_read(data: ReadInput, user: dict = Depends(get_current_user)):
    conn = _open()
    try:
        cur = conn.cursor()
        if data.keys:
            cur.executemany("INSERT IGNORE INTO AlertRead (UserId, AlertKey) VALUES (%s, %s)",
                            [(_user_id(user), k[:190]) for k in data.keys])
            conn.commit()
        return {"marked": len(data.keys)}
    finally:
        conn.close()