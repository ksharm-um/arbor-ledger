"""Small shared helpers: time, money, periods, hashing."""
from __future__ import annotations

import calendar
import hashlib
import json
from datetime import date, datetime, timedelta


# ───────────────────────── the demo clock ─────────────────────────
def demo_date() -> date | None:
    """settings.demo_today as a date (the pinned demo day), or None when it is not set to a valid date."""
    from .config import settings  # late import: config must not depend on util

    raw = str(settings.get("demo_today") or "").strip()
    try:
        return date.fromisoformat(raw[:10]) if raw else None
    except ValueError:
        return None


def now() -> datetime:
    """The app's clock: the demo day (settings.demo_today) plus the real local time of day.

    Every timestamp, 'today', age and relative time uses it, so new records land on the day the portals show.
    Without a demo day it is the real clock. (Internal timers such as native leases keep the real clock.)
    """
    real = datetime.now().astimezone()
    day = demo_date()
    if day is None or day == real.date():
        return real
    return datetime.combine(day, real.time().replace(tzinfo=None)).astimezone()


def now_iso() -> str:
    """Local ISO timestamp with offset, second precision (demo clock)."""
    return now().isoformat(timespec="seconds")


def today() -> str:
    """The demo clock's date, YYYY-MM-DD."""
    return now().date().isoformat()


def nice_date(value) -> str:
    """'2026-12-13' -> 'Dec 13' ('Jan 5, 2027' outside the demo year): dates people read are written out, never ISO."""
    try:
        day = date.fromisoformat(str(value)[:10])
    except (TypeError, ValueError):
        return str(value or "")
    year = (demo_date() or datetime.now().date()).year
    text = f"{calendar.month_abbr[day.month]} {day.day}"
    return text if day.year == year else f"{text}, {day.year}"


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
