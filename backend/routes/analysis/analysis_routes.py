# File: backend/routes/analysis/analysis_routes.py  (read only, no new tables)
from fastapi import APIRouter, Depends, HTTPException

from config.db_config import get_connection
from config.settings import DB_TABLES, MASTER_DB, REGISTER_TABLES
from utils.auth_helper import get_current_user

router = APIRouter(prefix="/api/analysis", tags=["Analysis"])


@router.get("")
def analysis(_user: dict = Depends(get_current_user)):
    conn = get_connection(MASTER_DB)
    if conn is None:
        raise HTTPException(503, "Unable to connect to the database")
    try:
        cur = conn.cursor(dictionary=True)
        head = REGISTER_TABLES["Shipment"]["table"]
        result = {}
        for section, cfg in REGISTER_TABLES.items():
            sql = f"SELECT * FROM `{cfg['table']}`"
            if section == "Shipment":
                sql += " WHERE isActive = 1"
            else:
                sql += f" WHERE ShipmentNo IN (SELECT ShipmentNo FROM `{head}` WHERE isActive = 1)"
            cur.execute(sql)
            result[section] = cur.fetchall()
        cur.execute(
            f"SELECT ShipmentNo, CurrencyCode, RateINR FROM `{DB_TABLES['register_shipment_currency']}` "
            f"WHERE ShipmentNo IN (SELECT ShipmentNo FROM `{head}` WHERE isActive = 1)"
        )
        result["ShipmentCurrencyRate"] = cur.fetchall()
        return result
    finally:
        conn.close()