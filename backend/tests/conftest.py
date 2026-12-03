"""Test isolation: the whole test session runs on a throwaway data folder.

app.config reads ARBOR_DATA_DIR when it is first imported, so it is set here, before any test module imports an app
module. The tests therefore never read or write backend/data: not the live workbook, not the document vault, and not
the saved runtime settings (which can hold API keys and Grok Bot routine URLs).
"""
from __future__ import annotations

import atexit
import os
import shutil
import tempfile

_DATA_DIR = tempfile.mkdtemp(prefix="arbor-tests-")
os.environ["ARBOR_DATA_DIR"] = _DATA_DIR
atexit.register(shutil.rmtree, _DATA_DIR, True)

# A developer's backend/.env (or shell) must not point the tests at real services or another demo date.
# config only fills variables that are not set yet, so these values win over .env.
for _name in ("XAI_API_KEY", "PUBLIC_BASE_URL", "GROKBOT_WEBHOOK_URL_AP", "GROKBOT_WEBHOOK_KEY_AP",
              "GROKBOT_WEBHOOK_URL_CLOSE", "GROKBOT_WEBHOOK_KEY_CLOSE"):
    os.environ[_name] = ""
os.environ["BOT_DRIVER"] = "sim"
os.environ["SIM_STEP_DELAY"] = "0"
os.environ["DEMO_TODAY"] = "2026-11-30"
os.environ["DEMO_PERIOD"] = "2026-11"


def pytest_report_header(config) -> str:
    return f"arbor test data dir: {_DATA_DIR} (backend/data is never touched)"
