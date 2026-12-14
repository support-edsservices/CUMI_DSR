"""Single place for the payment-term rules."""
import re
from datetime import date, timedelta

LABELS = {
    "BEFORE_DELIVERY": "Clear before delivery date",
    "AGAINST_PI": "Pay by proforma invoice date",
    "AGAINST_INVOICE": "Pay by invoice date",
    "NET_DAYS": "Pay within days",
    "NO_PAYMENT": "No payment needed",
    "REVIEW": "Term not recognised",
}


def classify(term: str | None) -> tuple[str, int | None, str | None]:
    """Return (category, days, base) where base is BL, INVOICE or BOE."""
    t = " ".join((term or "").lower().split())
    if re.search(r"free (replacement|sample)|no payment", t):
        return "NO_PAYMENT", None, None
    m = re.search(r"(\d+)\s*days?\b", t)
    if m:
        for base, pattern in (("BL", r"lading|\bb/?l\b|awb"), ("BOE", r"\bboe\b|bill of entry"), ("INVOICE", r"invoice")):
            if re.search(pattern, t):
                return "NET_DAYS", int(m[1]), base
        return "REVIEW", None, None
    if re.search(r"\bpi\b|pro ?forma|performa", t):
        return "AGAINST_PI", None, None
    if re.search(r"advance|before (delivery|dispatch)", t):
        return "BEFORE_DELIVERY", None, None
    if "against invoice" in t:
        return "AGAINST_INVOICE", None, None
    return "REVIEW", None, None


def from_master(row: dict | None, term: str | None) -> tuple[str, int | None, str | None]:
    """Use the rule saved in the Payment Terms master; fall back to reading the text."""
    basis = (row or {}).get("Basis")
    if not basis:
        return classify(term)
    days = row.get("Days") or 0
    if basis == "NONE":
        return "NO_PAYMENT", None, None
    if days or basis in ("BL", "BOE"):
        return "NET_DAYS", days, basis
    return {"DELIVERY": "BEFORE_DELIVERY", "PI": "AGAINST_PI", "INVOICE": "AGAINST_INVOICE"}[basis], None, None


def due_date(rule, delivery=None, pi=None, invoice=None, bl=None, boe=None) -> date | None:
    category, days, base = rule
    if category == "NET_DAYS":
        start = {"DELIVERY": delivery, "PI": pi, "BL": bl, "INVOICE": invoice, "BOE": boe}[base]
        return start + timedelta(days=days) if start else None
    return {"BEFORE_DELIVERY": delivery, "AGAINST_PI": pi, "AGAINST_INVOICE": invoice}.get(category)
