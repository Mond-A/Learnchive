"""Small per-user request limits for AI and upload endpoints."""

from __future__ import annotations

from ..db import get_current_user_id
from ..rate_limit import RateLimitUnavailable, consume_limits
from .exceptions import APIError


def enforce_user_limit(scope: str, *, limit: int, window: int) -> None:
    """Consume one per-user slot or raise a clear 429/503.

    The counter lives in the existing login_rate_limits SQLite table, so no
    Redis, worker-local memory, or extra infrastructure is required.
    """
    user_id = get_current_user_id()
    try:
        retry_after = consume_limits(
            [(f"{scope}:user:{user_id}", int(limit), int(window))]
        )
    except RateLimitUnavailable as exc:
        raise APIError(
            "限流服务暂时不可用，请稍后重试",
            code="RATE_LIMIT_UNAVAILABLE",
            status_code=503,
        ) from exc
    if retry_after:
        raise APIError(
            "操作过于频繁，请稍后重试",
            code="RATE_LIMITED",
            status_code=429,
            details={"retry_after": retry_after},
        )
