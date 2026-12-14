import os
import re
import secrets
import warnings
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env"

load_dotenv(ENV_PATH, override=True)

APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
MYSQL_HOST = os.getenv("MYSQL_HOST", "localhost")
try:
    MYSQL_PORT = int(os.getenv("MYSQL_PORT", "3306"))
except ValueError as exc:
    raise RuntimeError("MYSQL_PORT must be an integer between 1 and 65535") from exc
if not 1 <= MYSQL_PORT <= 65535:
    raise RuntimeError("MYSQL_PORT must be an integer between 1 and 65535")
MYSQL_USER = os.getenv("MYSQL_USER", "root")
MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "")

MASTER_DB = os.getenv("MASTER_DB", "cumi")
User_Table = os.getenv("USER_TABLE", "userDetails")
for identifier_name, identifier in (("MASTER_DB", MASTER_DB), ("USER_TABLE", User_Table)):
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", identifier):
        raise RuntimeError(f"{identifier_name} must be a valid MySQL identifier")

DB_TABLES = {
    "users": User_Table,
    "suppliers": "suppliers",
    "ports": "ports",
    "chas": "chas",
    "warehouses": "warehouses",
    "payment_terms": "payment_term_master",
    "shipment_modes": "shipment_modes",
    "countries": "countries",
    "prw_statuses": "prw_statuses",
    "materials": "materials",
    "shipments": "shipments",
    "shipment_pos": "shipment_pos",
    "shipment_invoices": "shipment_invoices",
    "shipment_bls": "shipment_bls",
    "shipment_boes": "shipment_boes",
    "shipment_attachments": "shipment_attachments",
    "shipment_audit": "shipment_audit",
    "invoice_payments": "invoice_payments",
    "material_id_master": "materialIDMaster",
    # Import Register (14 tables linked by ShipmentNo)
    "register_shipment": "Shipment",
    "register_purchase_order": "PurchaseOrder",
    "register_proforma_invoice": "ProformaInvoice",
    "register_commercial_invoice": "CommercialInvoice",
    "register_bill_of_entry": "BillOfEntry",
    "register_transport": "Transport",
    "register_payment_bank": "PaymentBank",
    "register_bank_details": "BankDetails",
    "register_grn_documents": "GRNDocuments",
    "register_letter_of_credit": "LetterOfCredit",
    "register_freight": "Freight",
    "register_epcg": "EPCG",
    "register_scrip_details": "ScripDetails",
    "register_cha_agent": "CHAAgent",
    # Import Register Master tables
    "master_divisions": "DivisionMaster",
    "master_vendors": "VendorMaster",
    "master_payment_terms": "PaymentTermMaster",
    "master_inco_terms": "IncoTermMaster",
    "master_currencies": "CurrencyMaster",
    "master_ports": "PortMaster",
    "master_countries": "CountryMaster",
    "master_freight_forwarders": "FreightForwarderMaster",
    "master_vessels": "VesselMaster",
    "master_cha_agents": "CHAAgentMaster",
    "master_suppliers": "SupplierMaster",
    "master_materials": "MaterialMaster",
}
DB_VIEWS = {
    "shipment_overview": "v_shipment_overview",
    "invoice_due": "v_invoice_due",
}
DB_PROCEDURES = {
    "next_shipment_number": "sp_next_sh_no",
}
for object_group in (DB_TABLES, DB_VIEWS, DB_PROCEDURES):
    for object_name in object_group.values():
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", object_name):
            raise RuntimeError("Database object names must be valid MySQL identifiers")

# Import Register table-to-column definitions (keyed by API/schema section name)
REGISTER_TABLES: dict[str, dict[str, object]] = {
    section: {"table": DB_TABLES[db_key], "columns": [*cols.split(), "AttachmentLink"]}
    for section, (db_key, cols) in {
        "Shipment": ("register_shipment", "Category Div Supplier Material Status"),
        "PurchaseOrder": ("register_purchase_order", "PONumber POCreatedDate POAuthDate VendorCode VendorName TotalPOValue CountryOfOrigin POCurrency PaymentTerms IncoTerms DeliveryDateETD ExpectedDateETA PaymentStatus"),
        "ProformaInvoice": ("register_proforma_invoice", "PO_No ProformaInvoiceNo ProformaInvoiceDate ProformaInvoiceValue ProformaInvoiceCurrency IsPaymentCompleted"),
        "CommercialInvoice": ("register_commercial_invoice", "PO_No CommercialInvoiceNo CommercialInvoiceDate CommercialInvoiceValue CommercialInvoiceCurrency DueDateOfPayment DueDays"),
        "BillOfEntry": ("register_bill_of_entry", "PO_No BOENumber BOEDate DutyType DutyTypeDate CommunicateToAccounts CommunicatedDate DutyChallanNo DutyValue PaidDate Port BOECurrency BOEValue"),
        "Transport": ("register_transport", "PO_No BLNo BLDate BL_MAWBNo BL_MAWBDate HBL_HAWBNo HBL_HAWBDate ShipmentMode FreightForwarderName VesselFlightName Liner PortOfDispatch PortOfDelivery"),
        "PaymentBank": ("register_payment_bank", "PO_No PaymentWorkflowNo PaymentWorkflowDate"),
        "BankDetails": ("register_bank_details", "PO_No BankAccNo IBANNo Swift BOAIdNo BOADate BOAValue BOACurrency RemittanceNo RemittanceDate RemittanceValue"),
        "GRNDocuments": ("register_grn_documents", "PO_No GRNNumber GRNDate CargoClearanceNo CargoClearanceDate GRNValueInPOCurr SupplierOrigInvoiceReceipt SupplierCOAReceipt FTAApplicable FTAReceipt SupplierInvoiceReceivedDate CourierName CourierDocNumber CourierDocDate"),
        "LetterOfCredit": ("register_letter_of_credit", "PO_No LCRequestDate LCDraftDate LCReleaseDate LCOpeningCharges AmendmentCharges"),
        "Freight": ("register_freight", "PO_No ImportFreightCharges"),
        "EPCG": ("register_epcg", "PO_No EPCGNo EPCGDate EPCGValue UsageValue UsageDate"),
        "ScripDetails": ("register_scrip_details", "PO_No ScripNo ScripValue ScripPort UsageDate UsageValue"),
        "CHAAgent": ("register_cha_agent", "PO_No CHAAgentName CHAAgentVendorCode ClearingCharges DeliveryOrderCharges CFS_AAICharges ImportDutyCharges LocalTransportCharges Storage Demurrage Detention"),
    }.items()
}
for _cfg in REGISTER_TABLES.values():
    for _col in _cfg["columns"]:
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", _col):
            raise RuntimeError("Register column names must be valid MySQL identifiers")

# Import Register Master definitions: slug -> (table, max_name_len, has_code)
MASTER_TABLES: dict[str, dict[str, object]] = {
    "divisions": {"table": DB_TABLES["master_divisions"], "max_length": 50, "has_code": False},
    "vendors": {"table": DB_TABLES["master_vendors"], "max_length": 200, "has_code": True, "code_max_length": 30},
    "payment-terms": {"table": DB_TABLES["master_payment_terms"], "max_length": 200, "has_code": False},
    "inco-terms": {"table": DB_TABLES["master_inco_terms"], "max_length": 200, "has_code": False},
    "currencies": {"table": DB_TABLES["master_currencies"], "max_length": 3, "has_code": False},
    "ports": {"table": DB_TABLES["master_ports"], "max_length": 100, "has_code": False},
    "countries": {"table": DB_TABLES["master_countries"], "max_length": 100, "has_code": False},
    "freight-forwarders": {"table": DB_TABLES["master_freight_forwarders"], "max_length": 200, "has_code": False},
    "vessels": {"table": DB_TABLES["master_vessels"], "max_length": 150, "has_code": False},
    "cha-agents": {"table": DB_TABLES["master_cha_agents"], "max_length": 200, "has_code": True, "code_max_length": 30},
    "suppliers": {"table": DB_TABLES["master_suppliers"], "max_length": 200, "has_code": False},
    "materials": {"table": DB_TABLES["master_materials"], "max_length": 200, "has_code": False},
}

_docs_root = Path(os.getenv("DOCS_ROOT", str(BASE_DIR / "docs")))
if not _docs_root.is_absolute():
    _docs_root = BASE_DIR / _docs_root
DOCS_ROOT = _docs_root.resolve()
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(25 * 1024 * 1024)))
if MAX_UPLOAD_BYTES < 1:
    raise RuntimeError("MAX_UPLOAD_BYTES must be greater than zero")

# ─────────────────────────────────────────────────────────────────────────────
# Common Role Configuration (Modify roles centrally here)
# ─────────────────────────────────────────────────────────────────────────────
ALL_ROLES = ["admin", "superadmin", "manager", "user"]

# Roles restricted to at most ONE user in the entire database
SINGLETON_ROLES = ["admin", "superadmin"]

# Roles that are auto-granted isGranted = True upon registration
AUTO_GRANTED_ROLES = ["admin", "superadmin"]

# Default role assigned if none specified
DEFAULT_ROLE = "user"

# ─────────────────────────────────────────────────────────────────────────────
# JWT configuration
# ─────────────────────────────────────────────────────────────────────────────
def _jwt_secret(environment_name: str) -> str:
    value = os.getenv(environment_name, "").strip()
    if value:
        if APP_ENV == "production" and len(value) < 32:
            raise RuntimeError(f"{environment_name} must contain at least 32 characters in production")
        return value
    if APP_ENV == "production":
        raise RuntimeError(f"{environment_name} must be set in production")
    warnings.warn(
        f"{environment_name} is unset; using an ephemeral development key. "
        "Set it in backend/.env to preserve sessions across restarts.",
        RuntimeWarning,
        stacklevel=2,
    )
    return secrets.token_urlsafe(48)


JWT_SECRET_KEY = _jwt_secret("JWT_SECRET_KEY")
JWT_REFRESH_SECRET_KEY = _jwt_secret("JWT_REFRESH_SECRET_KEY")
if JWT_SECRET_KEY == JWT_REFRESH_SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY and JWT_REFRESH_SECRET_KEY must be different")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")

# Token expiry: Access token = 15 minutes, Refresh token = 3 days
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "15"))
REFRESH_TOKEN_EXPIRE_DAYS = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "3"))

# CORS settings for HTTP & HTTPS support (local dev + cloud)
CORS_ORIGINS_RAW = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8001,http://127.0.0.1:8001"
)
CORS_ORIGINS = [origin.strip() for origin in CORS_ORIGINS_RAW.split(",") if origin.strip()]

# HttpOnly Cookie Configuration (auto-detects HTTP for dev and HTTPS for cloud)
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "auto")  # "auto", "true", or "false"
COOKIE_SAMESITE = os.getenv("COOKIE_SAMESITE", "lax")  # "lax" or "none" (for cross-domain HTTPS)
