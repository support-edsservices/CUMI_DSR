from typing import Any

from fastapi import Depends, HTTPException

from utils.auth_helper import get_current_user


def require_writer(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if str(user.get("role", "")).lower() not in {"manager", "admin", "superadmin"}:
        raise HTTPException(403, "Your account is not allowed to perform this action")
    if not user.get("is_granted", True):
        raise HTTPException(403, "Your account has not been granted access")
    return user
