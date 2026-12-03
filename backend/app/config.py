"""Configuration: env (.env) + runtime overrides persisted to data/runtime_settings.json.

Runtime overrides let the Firm Admin page paste Grok API keys / Grok Bot routine webhook
URLs without restarting the server. Secrets never go into the Excel workbook.
"""
from __future__ import annotations

import json
import os
import secrets
import threading
from contextvars import ContextVar
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/
REPO_DIR = BASE_DIR.parent
DATA_DIR = Path(os.environ.get("ARBOR_DATA_DIR") or (BASE_DIR / "data"))
VAULT_DIR = DATA_DIR / "vault"
SAMPLES_DIR = DATA_DIR / "samples"
WORKBOOK_PATH = DATA_DIR / "arbor_ledger.xlsx"
RUNTIME_SETTINGS_PATH = DATA_DIR / "runtime_settings.json"
BOTS_DIR = REPO_DIR / "bots"
if not BOTS_DIR.is_dir():
    BOTS_DIR = BASE_DIR / "bundled_bots"

ROUTINES = {
    "ap_invoice": "Bill to Pay (invoice -> human decision -> payment -> learning)",
    "month_end_close": "Month-end Close (reconcile -> client input -> sign-off -> publish)",
}

# Hosted workbooks share a process. Only an invited demo workspace can see its native routine configuration.
routine_access = ContextVar("routine_access", default=True)
hosted_workspace = ContextVar("hosted_workspace", default="")


def _load_dotenv() -> None:
    for candidate in (BASE_DIR / ".env", REPO_DIR / ".env"):
        if not candidate.exists():
            continue
        for raw in candidate.read_text().splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            value = value.strip().strip('"').strip("'")
            os.environ.setdefault(key.strip(), value)


_load_dotenv()


class Settings:
    """Layered settings: runtime JSON overrides > environment > defaults."""

    DEFAULTS = {
        "firm_name": "Arbor Ledger",
        "tagline": "The AI-native back office for small businesses",
        "demo_today": "2026-11-30",
        "demo_period": "2026-11",
        "xai_api_key": "",
        "xai_model": "grok-4.7",
        "xai_base_url": "https://api.x.ai/v1",
        "bot_driver": "auto",  # auto | native | api | sim
        "public_base_url": "",
        "native_timeout_seconds": 45,
        "sim_step_delay": 1.1,
        "port": 8000,
        # Grok Bot routine webhooks (per workflow) - "POST to" URL + key from the routine's Webhook section
        "grokbot_ap_invoice_url": "",
        "grokbot_ap_invoice_key": "",
        "grokbot_month_end_close_url": "",
        "grokbot_month_end_close_key": "",
        "system_paused": False,
    }
    ENV = {
        "xai_api_key": "XAI_API_KEY",
        "xai_model": "XAI_MODEL",
        "xai_base_url": "XAI_BASE_URL",
        "bot_driver": "BOT_DRIVER",
        "public_base_url": "PUBLIC_BASE_URL",
        "native_timeout_seconds": "NATIVE_TIMEOUT_SECONDS",
        "sim_step_delay": "SIM_STEP_DELAY",
        "port": "PORT",
        "grokbot_ap_invoice_url": "GROKBOT_WEBHOOK_URL_AP",
        "grokbot_ap_invoice_key": "GROKBOT_WEBHOOK_KEY_AP",
        "grokbot_month_end_close_url": "GROKBOT_WEBHOOK_URL_CLOSE",
        "grokbot_month_end_close_key": "GROKBOT_WEBHOOK_KEY_CLOSE",
        "firm_name": "FIRM_NAME",
        "demo_today": "DEMO_TODAY",
        "demo_period": "DEMO_PERIOD",
    }
    SECRET_KEYS = ("bot_api_token", "session_secret", "local_routine_key")

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._runtime: dict = {}
        self._listen_port: int | None = None  # the port uvicorn really listens on (see note_listen_port)
        self.reload_runtime()

    def reload_runtime(self) -> None:
        """Load the settings and signing keys belonging to the current workbook."""
        self._runtime = {}
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        if RUNTIME_SETTINGS_PATH.exists():
            try:
                self._runtime = json.loads(RUNTIME_SETTINGS_PATH.read_text())
            except Exception:
                self._runtime = {}
        changed = False
        env_secret = {"bot_api_token": "BOT_API_TOKEN", "session_secret": "SESSION_SECRET", "local_routine_key": "LOCAL_ROUTINE_KEY"}
        for key in self.SECRET_KEYS:
            if os.environ.get(env_secret[key]):
                self._runtime[key] = os.environ[env_secret[key]]
            elif not self._runtime.get(key):
                self._runtime[key] = ("arb_" if key == "bot_api_token" else "") + secrets.token_urlsafe(24)
                changed = True
        if changed:
            self._save()

    def _save(self) -> None:
        RUNTIME_SETTINGS_PATH.write_text(json.dumps(self._runtime, indent=2))

    def get(self, key: str):
        with self._lock:
            if key in self._runtime and self._runtime[key] is not None:
                return self._runtime[key]
        env_name = self.ENV.get(key)
        if env_name and os.environ.get(env_name):
            raw = os.environ[env_name]
            default = self.DEFAULTS.get(key)
            if isinstance(default, bool):
                return raw.lower() in ("1", "true", "yes")
            if isinstance(default, int):
                try:
                    return int(raw)
                except ValueError:
                    return default
            if isinstance(default, float):
                try:
                    return float(raw)
                except ValueError:
                    return default
            return raw
        return self.DEFAULTS.get(key)

    def update(self, *, keep_empty_secrets: bool = False, **changes) -> None:
        """Persist runtime overrides. Passing '' or None clears an override."""
        with self._lock:
            for key, value in changes.items():
                keep_empty = keep_empty_secrets and (key.startswith("grokbot_") or key == "xai_api_key")
                if value is None or (value == "" and not keep_empty):
                    self._runtime.pop(key, None)
                else:
                    self._runtime[key] = value
            self._save()

    def __getattr__(self, key: str):
        if key.startswith("_"):
            raise AttributeError(key)
        value = self.get(key)
        if value is None and key not in self.DEFAULTS and key not in self.SECRET_KEYS:
            raise AttributeError(key)
        return value

    # ---- derived ----
    def routine(self, key: str) -> dict:
        if not routine_access.get():
            return {"key": key, "url": "", "secret": ""}
        return {"key": key, "url": self.get(f"grokbot_{key}_url") or "", "secret": self.get(f"grokbot_{key}_key") or ""}

    def both_routines_ready(self) -> bool:
        routines = (self.routine(key) for key in ROUTINES)
        return all(routine["url"] and routine["secret"] for routine in routines)

    def native_configured(self, key: str | None = None) -> bool:
        keys = [key] if key else list(ROUTINES)
        return any(self.routine(k)["url"] for k in keys)

    def grok_configured(self) -> bool:
        return bool(self.get("xai_api_key"))

    def effective_driver(self, routine_key: str | None = None) -> str:
        """native -> Grok Bot routine webhook; api -> in-app Grok API orchestration; sim -> deterministic."""
        wanted = (self.get("bot_driver") or "auto").lower()
        native_ok = self.native_configured(routine_key)
        api_ok = self.grok_configured()
        if wanted == "native":
            return "native" if native_ok else ("api" if api_ok else "sim")
        if wanted == "api":
            return "api" if api_ok else "sim"
        if wanted == "sim":
            return "sim"
        if native_ok:
            return "native"
        return "api" if api_ok else "sim"

    def note_listen_port(self, port) -> None:
        """Remember the port the server listens on (recorded from incoming requests by app.main)."""
        try:
            port = int(port)
        except (TypeError, ValueError):
            return
        if 0 < port < 65536:
            self._listen_port = port

    def local_base_url(self) -> str:
        """How the backend reaches itself (in-app runner, bot call-back URLs): the port it listens on, else PORT."""
        return f"http://127.0.0.1:{self._listen_port or self.get('port')}"

    def external_base_url(self) -> str:
        return (self.get("public_base_url") or self.local_base_url()).rstrip("/")

    def callback_base_url(self) -> str:
        base = self.external_base_url()
        workspace = hosted_workspace.get()
        return f"{base}/api/demo/workspaces/{workspace}" if workspace else base

    @staticmethod
    def host_of(url: str) -> str | None:
        try:
            return urlparse(url).netloc or None
        except Exception:
            return None


settings = Settings()

# One vocabulary for the three drivers, shared with the frontend (frontend/src/lib/drivers.ts).
DRIVER_LABELS = {"native": "Grok Bot routines", "api": "Grok API", "sim": "Simulation"}


def ai_mode_label(driver: str) -> str:
    """The AI-mode line shown in both portals: the driver's name, plus why when the simulation runs for want of a key."""
    if driver == "sim" and not settings.grok_configured() and not settings.native_configured():
        return "Simulation (no API key)"
    return DRIVER_LABELS.get(driver, driver)
