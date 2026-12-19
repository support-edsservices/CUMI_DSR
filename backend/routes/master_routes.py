import logging
from typing import Any

import mysql.connector
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from config.db_config import get_connection
from config.settings import MASTER_DB, MASTER_TABLES
from utils.auth_helper import get_current_user

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/masters", tags=["Master Data"])


class MasterEntryInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    code: str | None = Field(default=None, max_length=30)
    percentage: float | None = Field(default=None, gt=0, le=100)
    days: int | None = Field(default=None, ge=0, le=730)
    basis: str | None = Field(default=None, pattern="^(DELIVERY|PI|INVOICE|BL|BOE|NONE|TWOWAY)$")
    rate_inr: float | None = Field(default=None, gt=0)


class CurrencyRateItem(BaseModel):
    id: int | None = None
    name: str = Field(..., min_length=1, max_length=3)
    rate_inr: float = Field(..., gt=0)


class BulkCurrencyRatesInput(BaseModel):
    rates: list[CurrencyRateItem] = Field(..., min_length=1)


# backend/routes/master_routes.py  (replace only _save_rule)
def _save_rule(cursor, master_type: str, table: str, entry_id: int, data: MasterEntryInput) -> None:
    if master_type != "payment-terms":
        return
    has_days, has_pct = bool(data.days), data.percentage is not None
    if data.basis in ("NONE", "TWOWAY"):
        ok = not has_days and not has_pct
    else:
        ok = data.basis is not None and has_days != has_pct
    if not ok:
        raise HTTPException(422, "Choose either days or percentage for this payment term, not both")
    cursor.execute(
        f"UPDATE `{table}` SET Percentage = %s, Days = %s, Basis = %s WHERE Id = %s",
        (data.percentage, data.days, data.basis, entry_id),
    )

def _connection():
    conn = get_connection(MASTER_DB)
    if conn is None:
        raise HTTPException(status_code=503, detail="Database service unavailable")
    return conn


def _actor(user: dict[str, Any]) -> str | None:
    phone = user.get("phone_number")
    return str(phone)[:20] if phone else None


def require_master_writer(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if str(user.get("role", "")).lower() not in {"manager", "admin", "superadmin"}:
        raise HTTPException(status_code=403, detail="Your account is not allowed to manage master data")
    if not user.get("is_granted", True):
        raise HTTPException(status_code=403, detail="Your account has not been granted access")
    return user


def _master_cfg(master_type: str) -> dict[str, Any]:
    cfg = MASTER_TABLES.get(master_type)
    if cfg is None:
        raise HTTPException(status_code=404, detail="Unknown master category")
    return cfg


def _clean_fields(cfg: dict[str, Any], data: MasterEntryInput) -> tuple[str, str | None]:
    name = data.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Name cannot be empty")
    max_len = int(cfg["max_length"])
    if len(name) > max_len:
        raise HTTPException(status_code=422, detail=f"Name must be at most {max_len} characters")
    code: str | None = None
    if cfg.get("has_code") and data.code is not None:
        code = data.code.strip() or None
        if code and len(code) > int(cfg.get("code_max_length", 30)):
            raise HTTPException(status_code=422, detail="Code must be at most 30 characters")
    return name, code


def _serialize_row(row: dict[str, Any], has_code: bool) -> dict[str, Any]:
    item: dict[str, Any] = {
        "id": row["Id"],
        "name": row["Name"],
        "is_active": bool(row["IsActive"]),
        "created_at": row["CreatedAt"].isoformat() if row.get("CreatedAt") else None,
        "updated_at": row["UpdatedAt"].isoformat() if row.get("UpdatedAt") else None,
    }
    if has_code:
        item["code"] = row.get("Code") or ""
    if "Basis" in row:
        item["percentage"] = float(row["Percentage"]) if row["Percentage"] is not None else None
        item["days"] = row["Days"]
        item["basis"] = row["Basis"]
    if "RateINR" in row:
        item["rate_inr"] = float(row["RateINR"]) if row["RateINR"] is not None else 1.0
    return item


@router.get("")
def list_all_active_masters(_user: dict[str, Any] = Depends(get_current_user)):
    conn = _connection()
    cursor = None
    try:
        cursor = conn.cursor(dictionary=True)
        result: dict[str, list[dict[str, Any]]] = {}
        for slug, cfg in MASTER_TABLES.items():
            table = str(cfg["table"])
            has_code = bool(cfg.get("has_code"))
            cols = "*"
            cursor.execute(f"SELECT {cols} FROM `{table}` WHERE IsActive = 1 ORDER BY Name ASC")
            result[slug] = [_serialize_row(r, has_code) for r in cursor.fetchall()]
        return result
    except mysql.connector.Error as exc:
        logger.exception("Could not list master data")
        raise HTTPException(status_code=500, detail="Could not load master data") from exc
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.get("/{master_type}")
def list_master_entries(
    master_type: str,
    active_only: bool = Query(default=False),
    _user: dict[str, Any] = Depends(get_current_user),
):
    cfg = _master_cfg(master_type)
    table = str(cfg["table"])
    has_code = bool(cfg.get("has_code"))
    cols = "*"
    where = "WHERE IsActive = 1" if active_only else ""
    conn = _connection()
    cursor = None
    try:
        cursor = conn.cursor(dictionary=True)
        cursor.execute(f"SELECT {cols} FROM `{table}` {where} ORDER BY IsActive DESC, Name ASC")
        return [_serialize_row(r, has_code) for r in cursor.fetchall()]
    except mysql.connector.Error as exc:
        logger.exception("Could not list %s", master_type)
        raise HTTPException(status_code=500, detail="Could not load master entries") from exc
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.post("/{master_type}", status_code=status.HTTP_201_CREATED)
def create_master_entry(
    master_type: str,
    data: MasterEntryInput,
    user: dict[str, Any] = Depends(require_master_writer),
):
    cfg = _master_cfg(master_type)
    table = str(cfg["table"])
    has_code = bool(cfg.get("has_code"))
    name, code = _clean_fields(cfg, data)
    conn = _connection()
    cursor = None
    try:
        cursor = conn.cursor(dictionary=True)
        if has_code:
            cursor.execute(
                f"INSERT INTO `{table}` (Code, Name, CreatedBy) VALUES (%s, %s, %s)",
                (code, name, _actor(user)),
            )
        else:
            cursor.execute(
                f"INSERT INTO `{table}` (Name, CreatedBy) VALUES (%s, %s)",
                (name, _actor(user)),
            )
        new_id = int(cursor.lastrowid)
        _save_rule(cursor, master_type, table, new_id, data)
        if master_type == "currencies":
            rate_val = 1.0 if name.upper() == "INR" else (data.rate_inr if data.rate_inr is not None else 1.0)
            cursor.execute(f"UPDATE `{table}` SET RateINR = %s WHERE Id = %s", (rate_val, new_id))
        conn.commit()
        return {
            "id": new_id,
            "name": name,
            **({"code": code or ""} if has_code else {}),
            **({"rate_inr": 1.0 if name.upper() == "INR" else (data.rate_inr or 1.0)} if master_type == "currencies" else {}),
            "is_active": True,
        }
    except mysql.connector.IntegrityError as exc:
        conn.rollback()
        raise HTTPException(status_code=409, detail="An entry with this name or code already exists") from exc
    except mysql.connector.Error as exc:
        conn.rollback()
        logger.exception("Could not create %s entry", master_type)
        raise HTTPException(status_code=500, detail="Could not create master entry") from exc
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.put("/currencies/rates")
def bulk_update_currency_rates(
    payload: BulkCurrencyRatesInput,
    user: dict[str, Any] = Depends(get_current_user),
):
    cfg = _master_cfg("currencies")
    table = str(cfg["table"])
    conn = _connection()
    cursor = None
    try:
        cursor = conn.cursor(dictionary=True)
        actor = _actor(user)
        for item in payload.rates:
            code = item.name.strip().upper()
            if not code or len(code) > 3:
                continue
            rate_val = 1.0 if code == "INR" else float(item.rate_inr)
            if item.id is not None:
                cursor.execute(
                    f"UPDATE `{table}` SET RateINR = %s WHERE Id = %s",
                    (rate_val, item.id),
                )
            else:
                cursor.execute(
                    f"INSERT INTO `{table}` (Name, RateINR, CreatedBy) VALUES (%s, %s, %s) "
                    f"ON DUPLICATE KEY UPDATE RateINR = VALUES(RateINR)",
                    (code, rate_val, actor),
                )
        conn.commit()
        cursor.execute(f"SELECT * FROM `{table}` WHERE IsActive = 1 ORDER BY Name ASC")
        return [_serialize_row(r, False) for r in cursor.fetchall()]
    except mysql.connector.Error as exc:
        conn.rollback()
        logger.exception("Could not bulk update currency rates")
        raise HTTPException(status_code=500, detail="Could not update currency rates") from exc
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.put("/{master_type}/{entry_id}")
def update_master_entry(
    master_type: str,
    entry_id: int,
    data: MasterEntryInput,
    _user: dict[str, Any] = Depends(require_master_writer),
):
    cfg = _master_cfg(master_type)
    table = str(cfg["table"])
    has_code = bool(cfg.get("has_code"))
    name, code = _clean_fields(cfg, data)
    conn = _connection()
    cursor = None
    try:
        cursor = conn.cursor()
        if has_code:
            cursor.execute(f"UPDATE `{table}` SET Code = %s, Name = %s WHERE Id = %s", (code, name, entry_id))
        else:
            cursor.execute(f"UPDATE `{table}` SET Name = %s WHERE Id = %s", (name, entry_id))
        if cursor.rowcount == 0:
            cursor.execute(f"SELECT Id FROM `{table}` WHERE Id = %s", (entry_id,))
            if cursor.fetchone() is None:
                raise HTTPException(status_code=404, detail="Master entry not found")
        _save_rule(cursor, master_type, table, entry_id, data)
        if master_type == "currencies" and data.rate_inr is not None:
            rate_val = 1.0 if name.upper() == "INR" else float(data.rate_inr)
            cursor.execute(f"UPDATE `{table}` SET RateINR = %s WHERE Id = %s", (rate_val, entry_id))
        conn.commit()
        return {
            "id": entry_id,
            "name": name,
            **({"code": code or ""} if has_code else {}),
            **({"rate_inr": 1.0 if name.upper() == "INR" else data.rate_inr} if master_type == "currencies" and data.rate_inr is not None else {}),
        }
    except HTTPException:
        conn.rollback()
        raise
    except mysql.connector.IntegrityError as exc:
        conn.rollback()
        raise HTTPException(status_code=409, detail="Another entry with this name or code already exists") from exc
    except mysql.connector.Error as exc:
        conn.rollback()
        logger.exception("Could not update %s entry", master_type)
        raise HTTPException(status_code=500, detail="Could not update master entry") from exc
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


def _set_active(master_type: str, entry_id: int, active: bool):
    cfg = _master_cfg(master_type)
    table = str(cfg["table"])
    conn = _connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(f"UPDATE `{table}` SET IsActive = %s WHERE Id = %s", (1 if active else 0, entry_id))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Master entry not found")
        conn.commit()
        return {"id": entry_id, "is_active": active}
    except HTTPException:
        conn.rollback()
        raise
    except mysql.connector.Error as exc:
        conn.rollback()
        logger.exception("Could not toggle %s entry", master_type)
        raise HTTPException(status_code=500, detail="Could not update master entry") from exc
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()


@router.patch("/{master_type}/{entry_id}/deactivate")
def deactivate_master_entry(
    master_type: str,
    entry_id: int,
    _user: dict[str, Any] = Depends(require_master_writer),
):
    return _set_active(master_type, entry_id, False)


@router.patch("/{master_type}/{entry_id}/activate")
def activate_master_entry(
    master_type: str,
    entry_id: int,
    _user: dict[str, Any] = Depends(require_master_writer),
):
    return _set_active(master_type, entry_id, True)


@router.delete("/{master_type}/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_master_entry(
    master_type: str,
    entry_id: int,
    _user: dict[str, Any] = Depends(require_master_writer),
):
    cfg = _master_cfg(master_type)
    table = str(cfg["table"])
    conn = _connection()
    cursor = None
    try:
        cursor = conn.cursor()
        cursor.execute(f"DELETE FROM `{table}` WHERE Id = %s", (entry_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Master entry not found")
        conn.commit()
    except HTTPException:
        conn.rollback()
        raise
    except mysql.connector.Error as exc:
        conn.rollback()
        logger.exception("Could not delete %s entry", master_type)
        raise HTTPException(status_code=500, detail="Could not delete master entry") from exc
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()