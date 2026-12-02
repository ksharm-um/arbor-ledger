"""Small shared helpers: time, money, periods, hashing."""
from __future__ import annotations

import calendar
import hashlib
import json
from datetime import date, datetime, timedelta


def now_iso() -> str:
    """Local ISO timestamp with offset, second precision."""
    return datetime.now().astimezone().isoformat(timespec="seconds")


def r2(x) -> float:
    """Round to cents and normalise -0.0 to 0.0."""
    v = round(float(x or 0), 2)
    return 0.0 if v == 0 else v


def stable_hash(obj) -> str:
    """Deterministic short hash of a JSON-able object (used to bind approvals to exact actions)."""
    blob = json.dumps(obj, sort_keys=True, default=str, separators=(",", ":"))
    return hashlib.sha256(blob.encode()).hexdigest()[:16]


def period_of(d: str) -> str:
    """'2026-11-30' -> '2026-11'."""
    return str(d)[:7]


def period_bounds(period: str) -> tuple[str, str]:
    y, m = (int(p) for p in period.split("-"))
    last = calendar.monthrange(y, m)[1]
    return f"{period}-01", f"{period}-{last:02d}"


def period_label(period: str) -> str:
    y, m = (int(p) for p in period.split("-"))
    return f"{calendar.month_name[m]} {y}"


def short_label(period: str) -> str:
    return calendar.month_abbr[int(period.split("-")[1])]


def prev_period(period: str) -> str:
    y, m = (int(p) for p in period.split("-"))
    return f"{y - 1}-12" if m == 1 else f"{y}-{m - 1:02d}"


def next_period(period: str) -> str:
    y, m = (int(p) for p in period.split("-"))
    return f"{y + 1}-01" if m == 12 else f"{y}-{m + 1:02d}"


def parse_date(s: str) -> date:
    return date.fromisoformat(str(s)[:10])


def add_days(d: str, n: int) -> str:
    return (parse_date(d) + timedelta(days=n)).isoformat()


def days_between(a: str, b: str) -> int:
    """b - a in days."""
    return (parse_date(b) - parse_date(a)).days


def money(x) -> str:
    v = r2(x)
    return f"-${abs(v):,.2f}" if v < 0 else f"${v:,.2f}"


def pct(x) -> str:
    return f"{float(x) * 100:.1f}%"


def plural(n: int, word: str, many: str | None = None) -> str:
    """'1 workflow', '3 workflows' (pass `many` for irregular plurals)."""
    return f"{n} {word if n == 1 else (many or word + 's')}"
