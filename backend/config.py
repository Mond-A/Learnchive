"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[1]
ENV_PATH = PROJECT_ROOT / ".env"
load_dotenv(ENV_PATH)


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return default


def _resolve_path(raw: str, default: str) -> Path:
    value = Path(raw or default).expanduser()
    if not value.is_absolute():
        value = PROJECT_ROOT / value
    return value.resolve()


class Config:
    APP_NAME = "Learnchive"
    APP_VERSION = "2.2.0"

    # Authentication is mandatory. These deliberately have no usable default:
    # create_app() fails with a clear error until both are supplied.
    SECRET_KEY = os.getenv("SECRET_KEY", "").strip()
    STUDYFLOW_PASSWORD_HASH = os.getenv("STUDYFLOW_PASSWORD_HASH", "").strip()

    SESSION_COOKIE_NAME = "studyflow_session"
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = os.getenv("SESSION_COOKIE_SAMESITE", "Lax").strip() or "Lax"
    SESSION_COOKIE_SECURE = _env_bool("SESSION_COOKIE_SECURE", False)
    PERMANENT_SESSION_LIFETIME = timedelta(
        hours=max(1, min(_env_int("SESSION_LIFETIME_HOURS", 12), 168))
    )
    SESSION_REFRESH_EACH_REQUEST = True

    LOGIN_MAX_ATTEMPTS = max(1, min(_env_int("LOGIN_MAX_ATTEMPTS", 5), 20))
    LOGIN_WINDOW_SECONDS = max(60, min(_env_int("LOGIN_WINDOW_SECONDS", 900), 86400))

    # Shared registration/verification-email limits. The IP limit is
    # intentionally generous for shared/NAT networks; the per-email and
    # process-wide limits carry most of the abuse protection.
    ACCOUNT_RATE_WINDOW_SECONDS = max(
        60, min(_env_int("ACCOUNT_RATE_WINDOW_SECONDS", 3600), 86400)
    )
    REGISTER_IP_LIMIT = max(1, min(_env_int("REGISTER_IP_LIMIT", 20), 1000))
    REGISTER_EMAIL_LIMIT = max(1, min(_env_int("REGISTER_EMAIL_LIMIT", 3), 100))
    REGISTER_GLOBAL_LIMIT = max(1, min(_env_int("REGISTER_GLOBAL_LIMIT", 100), 10000))
    RESEND_IP_LIMIT = max(1, min(_env_int("RESEND_IP_LIMIT", 20), 1000))
    RESEND_EMAIL_LIMIT = max(1, min(_env_int("RESEND_EMAIL_LIMIT", 5), 100))
    RESEND_GLOBAL_LIMIT = max(1, min(_env_int("RESEND_GLOBAL_LIMIT", 200), 10000))
    TRUST_PROXY = _env_bool("TRUST_PROXY", False)

    # Lightweight per-user AI/upload limits backed by the existing SQLite
    # rate-limit table. No Redis or external service is required.
    AI_RATE_WINDOW_SECONDS = max(60, min(_env_int("AI_RATE_WINDOW_SECONDS", 3600), 86400))
    AI_RATE_USER_LIMIT = max(1, min(_env_int("AI_RATE_USER_LIMIT", 120), 10000))
    UPLOAD_RATE_WINDOW_SECONDS = max(
        60, min(_env_int("UPLOAD_RATE_WINDOW_SECONDS", 3600), 86400)
    )
    UPLOAD_RATE_USER_LIMIT = max(1, min(_env_int("UPLOAD_RATE_USER_LIMIT", 30), 10000))

    # Iteration 1 email accounts. Console is for local development only; a
    # deployment must set MAIL_BACKEND=smtp and the SMTP values explicitly.
    MAIL_BACKEND = os.getenv("MAIL_BACKEND", "console").strip().lower() or "console"
    MAIL_FROM = os.getenv("MAIL_FROM", "Learnchive <no-reply@localhost>").strip()
    PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "http://127.0.0.1:5000").strip().rstrip("/")
    SMTP_HOST = os.getenv("SMTP_HOST", "").strip()
    SMTP_PORT = max(1, _env_int("SMTP_PORT", 587))
    SMTP_USERNAME = os.getenv("SMTP_USERNAME", "").strip()
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
    SMTP_USE_TLS = _env_bool("SMTP_USE_TLS", True)
    SMTP_USE_SSL = _env_bool("SMTP_USE_SSL", False)
    EMAIL_VERIFICATION_HOURS = max(1, min(_env_int("EMAIL_VERIFICATION_HOURS", 24), 168))
    PASSWORD_MIN_LENGTH = max(10, min(_env_int("PASSWORD_MIN_LENGTH", 12), 64))

    FRONTEND_DIR = PROJECT_ROOT / "frontend"
    DATABASE_PATH = _resolve_path(os.getenv("DATABASE_PATH", ""), "data/studyflow.db")
    UPLOAD_DIR = _resolve_path(os.getenv("UPLOAD_DIR", ""), "data/uploads")
    TIMEZONE = os.getenv("TIMEZONE", "Asia/Shanghai")

    MAX_CONTENT_LENGTH = 100 * 1024 * 1024  # batch upload cap
    MAX_IMAGE_BYTES = 8 * 1024 * 1024
    MAX_DOCUMENT_BYTES = 20 * 1024 * 1024
    MAX_UPLOAD_FILES = 9
    ALLOWED_IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
    ALLOWED_DOCUMENT_EXTENSIONS = {"doc", "docx", "pdf"}

    SEED_DEMO = _env_bool("SEED_DEMO", True)
    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "").split(",")
        if origin.strip()
    ]

    # auto | on | off
    AI_DEMO_MODE = os.getenv("AI_DEMO_MODE", "auto").strip().lower() or "auto"
    AI_TIMEOUT = _env_int("AI_TIMEOUT", 60)
    AI_MAX_RETRIES = max(0, min(_env_int("AI_MAX_RETRIES", 2), 4))

    AI_TEXT_PROVIDER = os.getenv("AI_TEXT_PROVIDER", "deepseek")
    AI_TEXT_API_KEY = os.getenv("AI_TEXT_API_KEY", "")
    AI_TEXT_BASE_URL = os.getenv("AI_TEXT_BASE_URL", "https://api.deepseek.com/v1").rstrip("/")
    AI_TEXT_MODEL = os.getenv("AI_TEXT_MODEL", "deepseek-chat")

    AI_VISION_PROVIDER = os.getenv("AI_VISION_PROVIDER", "qwen")
    AI_VISION_API_KEY = os.getenv("AI_VISION_API_KEY", "")
    # Base URL is deliberately required from the environment. See
    # AI_VISION_BASE_URL in .env.example (DashScope OpenAI-compatible mode).
    AI_VISION_BASE_URL = os.getenv("AI_VISION_BASE_URL", "").strip().rstrip("/")
    AI_VISION_MODEL = (
        os.getenv("AI_VISION_MODEL", "").strip() or "qwen3.8-flash"
    )
    AI_TEXT_MODELS = os.getenv("AI_TEXT_MODELS", "").strip()
    AI_VISION_MODELS = os.getenv("AI_VISION_MODELS", "").strip()

    # Additional admin-managed OpenAI-compatible providers. Model IDs are
    # explicit comma-separated lists; no supplier model name is assumed.
    AI_KIMI_API_KEY = os.getenv("AI_KIMI_API_KEY", "").strip()
    AI_KIMI_BASE_URL = os.getenv(
        "AI_KIMI_BASE_URL", "https://api.moonshot.cn/v1"
    ).strip().rstrip("/")
    AI_KIMI_TEXT_MODELS = os.getenv("AI_KIMI_TEXT_MODELS", "").strip()
    AI_KIMI_VISION_MODELS = os.getenv("AI_KIMI_VISION_MODELS", "").strip()

    AI_GLM_API_KEY = os.getenv("AI_GLM_API_KEY", "").strip()
    AI_GLM_BASE_URL = os.getenv(
        "AI_GLM_BASE_URL", "https://open.bigmodel.cn/api/paas/v4"
    ).strip().rstrip("/")
    AI_GLM_TEXT_MODELS = os.getenv("AI_GLM_TEXT_MODELS", "").strip()
    AI_GLM_VISION_MODELS = os.getenv("AI_GLM_VISION_MODELS", "").strip()

    JSON_SORT_KEYS = False
