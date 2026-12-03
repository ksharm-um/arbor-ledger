"""Deterministic accounting engine: pure functions over the store.

Bots only *propose*; everything that validates, posts or reports goes through this module.
Return shapes are exactly the TypeScript types in frontend/src/lib/types.ts
(Account, JournalEntry, PnL, BalanceSheet, CashFlow, TrialBalance, ArView, ApView, Bill, Invoice,
FinancialOverview, PeriodInfo, LedgerRow, VarianceRow).

Conventions
  * Money is summed in integer cents and returned as floats rounded with r2.
  * Only POSTED journal entries affect balances and reports.
  * A balance is signed by the account's normal side (so contra accounts such as 1590 Accumulated
    Depreciation and 3200 Owner Draws come back positive and are shown negative on the balance sheet).
"""
from __future__ import annotations

from collections import Counter, defaultdict

from .config import settings
from .store import store
from .util import (
    add_days,
    days_between,
    money,
    now_iso,
    parse_date,
    pct,
    period_bounds,
    period_label,
    period_of,
    prev_period,
    r2,
    short_label,
)

CASH = "1000"
AR = "1100"
AP = "2000"
EARNINGS_CODE = "3900"
EARNINGS_NAME = "Current year earnings"
PNL_TYPES = ("revenue", "cogs", "expense")
OPEN_BILL_STATUSES = ("awaiting_authorization", "approved")
MATERIAL_BURN = 0.02  # cash falling by less than 2% of the balance a month is drift, not a burn rate (no runway)
AR_BUCKETS = ("Current", "1-30 days", "31-60 days", "61+ days")
AP_BUCKETS = ("Overdue", "Due within 7 days", "Due in 8-30 days", "Due in 31+ days")

# cash-flow statement wording, by counter-account
_INFLOW_NAMES = {
    "1100": "Customer payments received",
    "2400": "Sales tax collected",
    "2700": "Loan proceeds",
    "3000": "Owner contributions",
    "4010": "Wholesale sales",
    "4020": "Cafe & retail sales (net of card fees)",
    "4030": "Service revenue collected",
    "4900": "Other income",
}
_OUTFLOW_NAMES = {
    "1200": "Inventory purchases",
    "1300": "Prepaid expenses",
    "1500": "Equipment purchases",
    "2000": "Vendor bills paid",
    "2100": "Credit card payments",
    "2200": "Accrued liabilities paid",
    "2300": "Payroll taxes remitted",
    "2400": "Sales tax remitted",
    "2700": "Loan principal repaid",
    "3200": "Owner draws",
    "6000": "Payroll",
}


class AccountingError(ValueError):
    """Raised when a proposal fails deterministic validation."""


# ───────────────────────────── helpers ─────────────────────────────
def _cents(x) -> int:
    if x is None or x == "":
        return 0
    v = float(x)
    if v != v or v in (float("inf"), float("-inf")):
        raise ValueError("not a finite number")
    return int(round(v * 100))


def _money(cents: int) -> float:
    return r2(cents / 100)


def _acct_map() -> dict[str, dict]:
    return {a["code"]: a for a in store.all("accounts")}


def _account_out(row: dict) -> dict:
    return {"code": row["code"], "name": row["name"], "type": row["type"], "normal": row["normal"],
            "description": row.get("description")}


def _posted(client_id: str, start: str | None = None, end: str | None = None) -> list[dict]:
    rows = store.find("journal_entries", client_id=client_id, status="posted")
    if start:
        rows = [e for e in rows if str(e["date"]) >= start]
    if end:
        rows = [e for e in rows if str(e["date"]) <= end]
    return rows


def _raw_cents(client_id: str, start: str | None = None, end: str | None = None) -> dict[str, int]:
    """code -> (debits - credits) in cents over posted entries in [start, end]."""
    tot: dict[str, int] = defaultdict(int)
    for e in _posted(client_id, start, end):
        for line in e.get("lines") or []:
            tot[line["account_code"]] += _cents(line.get("debit")) - _cents(line.get("credit"))
    return tot


def _signed(acct: dict, raw_cents: int) -> int:
    return raw_cents if acct["normal"] == "debit" else -raw_cents


def _today(as_of: str | None) -> str:
    return str(as_of or settings.demo_today)[:10]


def _period(period: str | None) -> str:
    return str(period or settings.demo_period)[:7]


def _require_client(client_id: str) -> dict:
    row = store.get("clients", client_id)
    if row is None:
        raise AccountingError(f"Unknown client {client_id}")
    return row


# ───────────────────────────── chart of accounts ─────────────────────────────
def accounts() -> list[dict]:
    """Account[] sorted by code."""
    return [_account_out(a) for a in sorted(store.all("accounts"), key=lambda a: str(a["code"]))]


def account(code: str) -> dict:
    row = store.get("accounts", str(code).strip()) if code is not None else None
    if row is None:
        raise AccountingError(f"Unknown account {code}")
    return _account_out(row)


def find_account(text: str) -> dict | None:
    """By exact code, else case-insensitive name match (exact, then contains)."""
    if text is None:
        return None
    needle = str(text).strip()
    if not needle:
        return None
    row = store.get("accounts", needle)
    if row is None:
        head = needle.replace("-", " ").replace(":", " ").split()[0]
        if head.isdigit():
            row = store.get("accounts", head)
    if row is not None:
        return _account_out(row)
    low = needle.lower()
    rows = sorted(store.all("accounts"), key=lambda a: str(a["code"]))
    for a in rows:
        if str(a["name"]).lower() == low:
            return _account_out(a)
    for a in rows:
        if low in str(a["name"]).lower():
            return _account_out(a)
    for a in rows:
        if str(a["name"]).lower() in low:
            return _account_out(a)
    return None


# ───────────────────────────── journal entries ─────────────────────────────
def validate_lines(lines: list[dict]) -> list[dict]:
    """Validate and normalise journal lines. Returns JournalLine dicts; raises AccountingError."""
    if not isinstance(lines, (list, tuple)):
        raise AccountingError("Journal lines must be a list")
    out: list[dict] = []
    total_debit = total_credit = 0
    for i, raw in enumerate(lines, 1):
        if not isinstance(raw, dict):
            raise AccountingError(f"Line {i}: must be an object with account_code, debit, credit")
        code = raw.get("account_code")
        if code in (None, ""):
            code = raw.get("code") or raw.get("account")
        if code in (None, ""):
            raise AccountingError(f"Line {i}: account_code is required")
        acct = store.get("accounts", str(code).strip())
        if acct is None:
            raise AccountingError(f"Line {i}: unknown account {code}")
        try:
            debit = _cents(raw.get("debit"))
            credit = _cents(raw.get("credit"))
        except (TypeError, ValueError):
            raise AccountingError(f"Line {i} ({acct['code']}): debit and credit must be numbers") from None
        if debit < 0 or credit < 0:
            raise AccountingError(f"Line {i} ({acct['code']}): amounts cannot be negative")
        if debit and credit:
            raise AccountingError(f"Line {i} ({acct['code']}): a line cannot be both a debit and a credit")
        if not debit and not credit:
            continue  # zero lines carry no information
        total_debit += debit
        total_credit += credit
        memo = raw.get("memo")
        out.append({
            "account_code": acct["code"],
            "account_name": acct["name"],
            "debit": _money(debit),
            "credit": _money(credit),
            "memo": str(memo) if memo not in (None, "") else None,
        })
    if len(out) < 2:
        raise AccountingError("A journal entry needs at least two lines with amounts")
    if total_debit != total_credit:
        raise AccountingError(
            f"Entry does not balance: debits {money(total_debit / 100)} vs credits {money(total_credit / 100)}")
    if total_debit <= 0:
        raise AccountingError("Entry total must be greater than zero")
    return out


def entry_out(row: dict) -> dict:
    """JournalEntry (adds total = sum of debits)."""
    lines = [{
        "account_code": line.get("account_code"),
        "account_name": line.get("account_name"),
        "debit": r2(line.get("debit")),
        "credit": r2(line.get("credit")),
        "memo": line.get("memo"),
    } for line in (row.get("lines") or [])]
    return {
        "id": row["id"],
        "client_id": row.get("client_id"),
        "date": row.get("date"),
        "period": row.get("period"),
        "memo": row.get("memo") or "",
        "lines": lines,
        "status": row.get("status"),
        "source_type": row.get("source_type") or "adjustment",
        "source_id": row.get("source_id"),
        "workflow_id": row.get("workflow_id"),
        "created_by": row.get("created_by") or "system",
        "approved_by": row.get("approved_by"),
        "policy_version": row.get("policy_version"),
        "rule_id": row.get("rule_id"),
        "created_at": row.get("created_at"),
        "posted_at": row.get("posted_at"),
        "total": _money(sum(_cents(line["debit"]) for line in lines)),
    }


def create_entry(client_id, date, memo, lines, *, status="posted", source_type="adjustment", source_id=None,
                 workflow_id=None, created_by="system", approved_by=None, policy_version=None, rule_id=None,
                 created_at=None, posted_at=None) -> dict:
    """Validate and insert a journal entry. `created_at` / `posted_at` default to now (seed passes history)."""
    _require_client(client_id)
    if status not in ("proposed", "posted"):
        raise AccountingError(f"An entry can only be created as proposed or posted, not {status!r}")
    try:
        date = parse_date(date).isoformat()
    except (TypeError, ValueError):
        raise AccountingError(f"Invalid entry date {date!r}") from None
    clean = validate_lines(lines)
    stamp = created_at or now_iso()
    with store.lock():
        row = store.insert("journal_entries", {
            "client_id": client_id,
            "date": date,
            "period": period_of(date),
            "memo": str(memo or "").strip(),
            "lines": clean,
            "status": status,
            "source_type": source_type or "adjustment",
            "source_id": source_id,
            "workflow_id": workflow_id,
            "created_by": created_by or "system",
            "approved_by": approved_by,
            "policy_version": policy_version,
            "rule_id": rule_id,
            "created_at": stamp,
            "posted_at": (posted_at or stamp) if status == "posted" else None,
        })
    return entry_out(row)


def post_entry(entry_id, approved_by) -> dict:
    """proposed -> posted. Idempotent if already posted; error if rejected / superseded."""
    with store.lock():
        row = store.get("journal_entries", entry_id)
        if row is None:
            raise AccountingError(f"Unknown journal entry {entry_id}")
        if row["status"] == "posted":
            return entry_out(row)
        if row["status"] != "proposed":
            raise AccountingError(f"Entry {entry_id} is {row['status']} and cannot be posted")
        validate_lines(row.get("lines") or [])  # never post something that no longer balances
        row = store.update("journal_entries", entry_id, status="posted", approved_by=approved_by,
                           posted_at=now_iso())
    return entry_out(row)


def reject_entry(entry_id, status="rejected") -> dict:
    """proposed -> rejected | superseded. Posted entries are never un-posted (reverse them instead)."""
    if status not in ("rejected", "superseded"):
        raise AccountingError("status must be 'rejected' or 'superseded'")
    with store.lock():
        row = store.get("journal_entries", entry_id)
        if row is None:
            raise AccountingError(f"Unknown journal entry {entry_id}")
        if row["status"] == status:
            return entry_out(row)
        if row["status"] == "posted":
            raise AccountingError(f"Entry {entry_id} is posted; post a reversing entry instead of rejecting it")
        row = store.update("journal_entries", entry_id, status=status)
    return entry_out(row)


# ───────────────────────────── balances & statements ─────────────────────────────
def balances(client_id, *, start=None, end=None) -> dict[str, float]:
    """POSTED entries only, date in [start, end] inclusive. code -> balance signed by the normal side."""
    raw = _raw_cents(client_id, start, end)
    acct = _acct_map()
    return {code: _money(_signed(a, raw.get(code, 0))) for code, a in sorted(acct.items())}


def cash_balance(client_id, as_of=None) -> float:
    """Book balance of 1000 Operating Cash at `as_of` (posted)."""
    return _money(_raw_cents(client_id, None, _today(as_of)).get(CASH, 0))


def trial_balance(client_id, as_of=None) -> dict:
    as_of = _today(as_of)
    raw = _raw_cents(client_id, None, as_of)
    rows = []
    total_debit = total_credit = 0
    for code, a in sorted(_acct_map().items()):
        v = raw.get(code, 0)
        if v == 0:
            continue
        debit, credit = (v, 0) if v > 0 else (0, -v)
        total_debit += debit
        total_credit += credit
        rows.append({"code": code, "name": a["name"], "type": a["type"], "debit": _money(debit),
                     "credit": _money(credit)})
    return {"client_id": client_id, "as_of": as_of, "rows": rows, "total_debit": _money(total_debit),
            "total_credit": _money(total_credit), "balanced": total_debit == total_credit}


def _pnl_cents(client_id: str, period: str, acct: dict[str, dict]) -> dict[str, int]:
    """P&L account code -> amount (signed by normal side) in cents for one month."""
    start, end = period_bounds(period)
    raw = _raw_cents(client_id, start, end)
    return {code: _signed(acct[code], v) for code, v in raw.items()
            if code in acct and acct[code]["type"] in PNL_TYPES}


def _totals(amounts: dict[str, int], acct: dict[str, dict]) -> dict:
    rev = sum(v for c, v in amounts.items() if acct[c]["type"] == "revenue")
    cogs = sum(v for c, v in amounts.items() if acct[c]["type"] == "cogs")
    exp = sum(v for c, v in amounts.items() if acct[c]["type"] == "expense")
    gross = rev - cogs
    return {
        "total_revenue": _money(rev),
        "total_cogs": _money(cogs),
        "gross_profit": _money(gross),
        "gross_margin": round(gross / rev, 4) if rev else 0.0,
        "total_expenses": _money(exp),
        "net_income": _money(gross - exp),
    }


def pnl(client_id, period=None) -> dict:
    """PnL for one month; `prior` is the previous month (None if it has no P&L activity)."""
    period = _period(period)
    acct = _acct_map()
    cur = _pnl_cents(client_id, period, acct)
    prior_period = prev_period(period)
    pri = _pnl_cents(client_id, prior_period, acct)
    has_prior = any(v != 0 for v in pri.values())

    def section(kind: str) -> list[dict]:
        rows = []
        for code in sorted(set(cur) | set(pri)):
            if acct[code]["type"] != kind:
                continue
            amount, before = cur.get(code, 0), pri.get(code, 0)
            if amount == 0 and (before == 0 or not has_prior):
                continue
            rows.append({"code": code, "name": acct[code]["name"], "amount": _money(amount),
                         "prior": _money(before) if has_prior else None})
        return rows

    return {
        "client_id": client_id,
        "period": period,
        "label": period_label(period),
        "revenue": section("revenue"),
        "cogs": section("cogs"),
        "expenses": section("expense"),
        **_totals(cur, acct),
        "prior_period": prior_period if has_prior else None,
        "prior": _totals(pri, acct) if has_prior else None,
    }


def _bs_cents(raw: dict[str, int], acct: dict[str, dict]) -> tuple[dict, dict, dict, int]:
    """(assets, liabilities, equity, earnings) in presentation sign (cents)."""
    assets, liabilities, equity = {}, {}, {}
    earnings = 0
    for code, v in raw.items():
        a = acct.get(code)
        if a is None:
            continue
        kind = a["type"]
        if kind == "asset":
            assets[code] = v  # debit-positive; contra assets come out negative
        elif kind == "liability":
            liabilities[code] = -v
        elif kind == "equity":
            equity[code] = -v  # credit-positive; draws come out negative
        else:
            earnings += -v  # revenue credits less cogs/expense debits
    return assets, liabilities, equity, earnings


def balance_sheet(client_id, as_of=None) -> dict:
    """BalanceSheet; equity carries a computed 'Current year earnings' line so it always balances."""
    as_of = _today(as_of)
    acct = _acct_map()
    assets, liabilities, equity, earnings = _bs_cents(_raw_cents(client_id, None, as_of), acct)
    prior_end = period_bounds(prev_period(period_of(as_of)))[1]
    has_prior = bool(_posted(client_id, None, prior_end))
    p_assets, p_liabilities, p_equity, p_earnings = _bs_cents(
        _raw_cents(client_id, None, prior_end) if has_prior else {}, acct)

    def section(cur: dict, pri: dict) -> list[dict]:
        rows = []
        for code in sorted(set(cur) | set(pri)):
            amount, before = cur.get(code, 0), pri.get(code, 0)
            if amount == 0 and before == 0:
                continue
            rows.append({"code": code, "name": acct[code]["name"], "amount": _money(amount),
                         "prior": _money(before) if has_prior else None})
        return rows

    equity_rows = section(equity, p_equity)
    equity_rows.append({"code": EARNINGS_CODE, "name": EARNINGS_NAME, "amount": _money(earnings),
                        "prior": _money(p_earnings) if has_prior else None})
    total_assets = sum(assets.values())
    total_liabilities = sum(liabilities.values())
    total_equity = sum(equity.values()) + earnings
    return {
        "client_id": client_id,
        "as_of": as_of,
        "assets": section(assets, p_assets),
        "liabilities": section(liabilities, p_liabilities),
        "equity": equity_rows,
        "total_assets": _money(total_assets),
        "total_liabilities": _money(total_liabilities),
        "total_equity": _money(total_equity),
        "balanced": total_assets == total_liabilities + total_equity,
    }


def _cash_movements(client_id: str, start: str, end: str) -> tuple[dict[str, int], dict[str, int]]:
    """Direct method: each posted cash movement is attributed to its counter-accounts.

    For an entry with net cash in, the amount is spread over the counter lines that are net credits
    (pro rata); for net cash out, over the counter lines that are net debits. So payroll shows the net
    pay actually sent and card deposits show sales net of processor fees.
    """
    inflows: dict[str, int] = defaultdict(int)
    outflows: dict[str, int] = defaultdict(int)
    for e in _posted(client_id, start, end):
        if e.get("source_type") == "seed":
            continue  # opening balances are brought forward, not cash movements
        lines = e.get("lines") or []
        net = sum(_cents(l.get("debit")) - _cents(l.get("credit")) for l in lines if l["account_code"] == CASH)
        if net == 0:
            continue
        others: dict[str, int] = defaultdict(int)
        for l in lines:
            if l["account_code"] != CASH:
                others[l["account_code"]] += _cents(l.get("credit")) - _cents(l.get("debit"))
        if net > 0:
            pool = [(c, v) for c, v in others.items() if v > 0]
            target = inflows
        else:
            pool = [(c, -v) for c, v in others.items() if v < 0]
            target = outflows
        amount = abs(net)
        base = sum(v for _, v in pool)
        if base <= 0:
            target["other"] += amount
            continue
        allocated = 0
        for i, (code, v) in enumerate(pool):
            share = amount - allocated if i == len(pool) - 1 else amount * v // base
            allocated += share
            target[code] += share
    return inflows, outflows


def cash_flow(client_id, period=None) -> dict:
    """CashFlow (direct method) from posted entries touching 1000, grouped by counter-account."""
    period = _period(period)
    start, end = period_bounds(period)
    acct = _acct_map()
    inflows, outflows = _cash_movements(client_id, start, end)
    p_start, p_end = period_bounds(prev_period(period))
    p_in, p_out = _cash_movements(client_id, p_start, p_end)
    has_prior = bool(p_in or p_out)

    def section(cur: dict, pri: dict, names: dict) -> list[dict]:
        rows = []
        for code in set(cur) | set(pri):
            amount, before = cur.get(code, 0), pri.get(code, 0)
            if amount == 0 and before == 0:
                continue
            name = names.get(code) or (acct[code]["name"] if code in acct else "Other cash movements")
            rows.append({"code": code, "name": name, "amount": _money(amount),
                         "prior": _money(before) if has_prior else None})
        rows.sort(key=lambda r: (-r["amount"], r["code"]))
        return rows

    net_change = sum(inflows.values()) - sum(outflows.values())
    # opening = closing - movements, so balances brought forward inside the period count as opening cash
    opening = _raw_cents(client_id, None, end).get(CASH, 0) - net_change
    return {
        "client_id": client_id,
        "period": period,
        "label": period_label(period),
        "opening_cash": _money(opening),
        "closing_cash": _money(opening + net_change),
        "net_change": _money(net_change),
        "inflows": section(inflows, p_in, _INFLOW_NAMES),
        "outflows": section(outflows, p_out, _OUTFLOW_NAMES),
    }


# ───────────────────────────── receivables & payables ─────────────────────────────
def bill_out(row, as_of=None) -> dict:
    """Bill (adds days_until_due; negative = past due)."""
    as_of = _today(as_of)
    due = row.get("due_date") or row.get("invoice_date") or as_of
    return {
        "id": row["id"],
        "client_id": row.get("client_id"),
        "vendor_id": row.get("vendor_id"),
        "vendor_name": row.get("vendor_name") or "",
        "invoice_number": row.get("invoice_number") or "",
        "invoice_date": row.get("invoice_date") or "",
        "due_date": row.get("due_date") or "",
        "amount": r2(row.get("amount")),
        "currency": row.get("currency") or "USD",
        "description": row.get("description") or "",
        "category_code": row.get("category_code"),
        "category_name": row.get("category_name"),
        "status": row.get("status") or "processing",
        "document_id": row.get("document_id"),
        "workflow_id": row.get("workflow_id"),
        "entry_id": row.get("entry_id"),
        "payment_entry_id": row.get("payment_entry_id"),
        "paid_at": row.get("paid_at"),
        "payment_ref": row.get("payment_ref"),
        "payment_method": row.get("payment_method"),
        "days_until_due": days_between(as_of, due),
    }


def invoice_out(row, as_of=None) -> dict:
    """Invoice (adds days_overdue; status recomputed as open / overdue / paid)."""
    as_of = _today(as_of)
    balance = r2(row.get("balance"))
    paid = row.get("status") == "paid" or balance <= 0
    days_overdue = 0 if paid else max(0, days_between(row.get("due_date") or as_of, as_of))
    return {
        "id": row["id"],
        "client_id": row.get("client_id"),
        "customer_id": row.get("customer_id"),
        "customer_name": row.get("customer_name") or "",
        "number": row.get("number") or "",
        "issue_date": row.get("issue_date") or "",
        "due_date": row.get("due_date") or "",
        "amount": r2(row.get("amount")),
        "balance": 0.0 if paid else balance,
        "status": "paid" if paid else ("overdue" if days_overdue > 0 else "open"),
        "last_reminder_at": row.get("last_reminder_at"),
        "days_overdue": days_overdue,
    }


def _buckets(labels: tuple[str, ...]) -> dict[str, list[int]]:
    return {label: [0, 0] for label in labels}


def _bucket_rows(buckets: dict[str, list[int]]) -> list[dict]:
    return [{"label": label, "amount": _money(v[0]), "count": v[1]} for label, v in buckets.items()]


def ar_view(client_id, as_of=None) -> dict:
    """ArView: unpaid invoices, most overdue first, with aging."""
    as_of = _today(as_of)
    rows = [invoice_out(r, as_of) for r in store.find("invoices", client_id=client_id)]
    rows = [r for r in rows if r["status"] != "paid"]
    rows.sort(key=lambda r: (-r["days_overdue"], r["due_date"], r["id"]))
    buckets = _buckets(AR_BUCKETS)
    total = overdue = 0
    for r in rows:
        days, cents = r["days_overdue"], _cents(r["balance"])
        label = AR_BUCKETS[0] if days <= 0 else AR_BUCKETS[1] if days <= 30 else AR_BUCKETS[2] if days <= 60 \
            else AR_BUCKETS[3]
        buckets[label][0] += cents
        buckets[label][1] += 1
        total += cents
        if days > 0:
            overdue += cents
    return {"aging": _bucket_rows(buckets), "total": _money(total), "overdue": _money(overdue), "invoices": rows}


def ap_view(client_id, as_of=None) -> dict:
    """ApView: bills that are approved or awaiting the client's authorization, soonest due first."""
    as_of = _today(as_of)
    rows = [bill_out(r, as_of) for r in store.find("bills", client_id=client_id)
            if r.get("status") in OPEN_BILL_STATUSES]
    rows.sort(key=lambda r: (r["due_date"], r["id"]))
    buckets = _buckets(AP_BUCKETS)
    total = due_7d = 0
    for r in rows:
        days, cents = r["days_until_due"], _cents(r["amount"])
        label = AP_BUCKETS[0] if days < 0 else AP_BUCKETS[1] if days <= 7 else AP_BUCKETS[2] if days <= 30 \
            else AP_BUCKETS[3]
        buckets[label][0] += cents
        buckets[label][1] += 1
        total += cents
        if days <= 7:
            due_7d += cents
    return {"aging": _bucket_rows(buckets), "total": _money(total), "due_7d": _money(due_7d), "bills": rows}


def vendor_history(client_id, vendor_name) -> dict:
    """How this vendor's paid / approved bills were coded before."""
    name = str(vendor_name or "").strip().lower()
    bills = [b for b in store.find("bills", client_id=client_id)
             if b.get("status") in ("paid", "approved") and str(b.get("vendor_name") or "").strip().lower() == name]
    if not name or not bills:
        return {"count": 0, "top_account": None, "accounts": {}, "avg_amount": 0.0, "last_amount": 0.0}
    bills.sort(key=lambda b: (str(b.get("invoice_date") or ""), b["id"]))
    counts = Counter(str(b["category_code"]) for b in bills if b.get("category_code"))
    top = None
    if counts:
        best = max(counts.values())
        tied = {c for c, n in counts.items() if n == best}
        top = next(str(b["category_code"]) for b in reversed(bills) if str(b.get("category_code")) in tied)
    total = sum(_cents(b.get("amount")) for b in bills)
    return {
        "count": len(bills),
        "top_account": top,
        "accounts": dict(sorted(counts.items())),
        "avg_amount": r2(total / 100 / len(bills)),
        "last_amount": r2(bills[-1].get("amount")),
    }


# ───────────────────────────── periods, ledger, variance, reconciliation ─────────────────────────────
def _close_rows(client_id: str) -> dict[str, dict]:
    return {str(r["period"]): r for r in store.find("close_periods", client_id=client_id)}


def periods(client_id) -> list[dict]:
    """PeriodInfo[], newest first: every month with P&L activity through the current period."""
    acct = _acct_map()
    current = _period(None)
    active = {current}
    for e in _posted(client_id):
        if any(acct.get(l["account_code"], {}).get("type") in PNL_TYPES for l in e.get("lines") or []):
            active.add(str(e["period"]))
    closes = _close_rows(client_id)
    active |= set(closes)
    closed = [p for p, r in closes.items() if r.get("status") == "closed"]
    last_closed = max(closed) if closed else None
    out = []
    p, first = max(active), min(active)
    while p >= first:
        row = closes.get(p)
        if row is not None:
            status = row.get("status") or "open"
        elif last_closed and p < last_closed:
            status = "closed"  # closed before the firm's first recorded close (books taken over closed)
        else:
            status = "open"
        out.append({"period": p, "label": period_label(p), "status": status})
        p = prev_period(p)
    return out


def account_ledger(client_id, code, period=None, *, include_proposed=False) -> list[dict]:
    """LedgerRow[] newest first for one account. period=None -> current period; "all" -> everything."""
    acct = account(code)
    if period == "all":
        start = end = None
    else:
        start, end = period_bounds(_period(period))
    doc_by_entry: dict[str, str] = {}
    for b in store.find("bills", client_id=client_id):
        if b.get("document_id"):
            for key in ("entry_id", "payment_entry_id"):
                if b.get(key):
                    doc_by_entry[b[key]] = b["document_id"]
    statuses = ("posted", "proposed") if include_proposed else ("posted",)
    rows = []
    for e in store.find("journal_entries", client_id=client_id):
        if e.get("status") not in statuses:
            continue
        d = str(e["date"])
        if (start and d < start) or (end and d > end):
            continue
        document_id = None
        if e.get("source_type") == "document" and e.get("source_id") and store.get("documents", e["source_id"]):
            document_id = e["source_id"]
        else:
            document_id = doc_by_entry.get(e["id"])
            if document_id is None and e.get("source_id"):
                bill = store.get("bills", e["source_id"])
                if bill is not None and bill.get("document_id"):
                    document_id = bill["document_id"]
        for line in e.get("lines") or []:
            if line["account_code"] != acct["code"]:
                continue
            debit, credit = _cents(line.get("debit")), _cents(line.get("credit"))
            rows.append({
                "entry_id": e["id"],
                "date": d,
                "memo": line.get("memo") or e.get("memo") or "",
                "account_code": acct["code"],
                "account_name": acct["name"],
                "debit": _money(debit),
                "credit": _money(credit),
                "amount": _money(_signed(acct, debit - credit)),
                "status": e["status"],
                "source_type": e.get("source_type") or "adjustment",
                "source_id": e.get("source_id"),
                "document_id": document_id,
                "created_by": e.get("created_by") or "system",
                "approved_by": e.get("approved_by"),
            })
    rows.sort(key=lambda r: (r["date"], r["entry_id"]), reverse=True)
    return rows


def variance(client_id, period) -> list[dict]:
    """VarianceRow[] for P&L accounts vs the previous month."""
    period = _period(period)
    acct = _acct_map()
    cur = _pnl_cents(client_id, period, acct)
    pri = _pnl_cents(client_id, prev_period(period), acct)
    prior_label = period_label(prev_period(period)).split()[0]
    rows = []
    for code in sorted(set(cur) | set(pri)):
        current, prior = cur.get(code, 0), pri.get(code, 0)
        if current == 0 and prior == 0:
            continue
        change = current - prior
        change_pct = round(change / prior, 4) if prior else None
        flagged = abs(change) >= 50000 and (change_pct is None or abs(change_pct) >= 0.15)
        comment = None
        if flagged:
            direction = "up" if change > 0 else "down"
            if prior == 0:
                comment = f"New this month: {money(current / 100)} with no activity in {prior_label}."
            elif current == 0:
                comment = f"Nothing booked yet this month vs {money(prior / 100)} in {prior_label}."
            else:
                comment = (f"{acct[code]['name']} is {direction} {money(abs(change) / 100)} "
                           f"({pct(abs(change_pct))}) vs {prior_label}.")
        rows.append({"code": code, "name": acct[code]["name"], "current": _money(current), "prior": _money(prior),
                     "change": _money(change), "change_pct": change_pct, "flagged": flagged, "comment": comment})
    return rows


def reconcile(client_id, period) -> dict:
    """Bank feed vs ledger for a month.

    bank_balance = opening bank balance + every bank transaction dated on or before the period end;
    book_balance = 1000 Operating Cash at the period end (posted). The difference is what the feed
    shows that the books do not yet (unmatched / unexplained transactions).
    """
    period = _period(period)
    _, end = period_bounds(period)
    client = _require_client(client_id)
    txns = store.find("bank_txns", client_id=client_id)
    bank = _cents(client.get("opening_bank_balance")) + sum(_cents(t.get("amount")) for t in txns
                                                           if str(t["date"]) <= end)
    book = _raw_cents(client_id, None, end).get(CASH, 0)
    in_period = [t for t in txns if str(t.get("period") or period_of(t["date"])) == period]
    open_txns = [dict(t) for t in in_period if t.get("status") in ("unmatched", "needs_explanation")]
    open_txns.sort(key=lambda t: (str(t["date"]), t["id"]))
    return {
        "bank_balance": _money(bank),
        "book_balance": _money(book),
        "difference": _money(bank - book),
        "matched": sum(1 for t in in_period if t.get("status") in ("matched", "categorized")),
        "unmatched": len(open_txns),
        "auto_categorized": sum(1 for t in in_period if t.get("status") == "categorized"),
        "unmatched_txns": open_txns,
    }


# ───────────────────────────── overview ─────────────────────────────
def _margin_driver(cur: dict) -> dict | None:
    """The COGS line whose share of revenue moved the most vs the prior month."""
    if not cur["total_revenue"] or not cur["prior"] or not cur["prior"]["total_revenue"]:
        return None
    best = None
    for line in cur["cogs"]:
        share = line["amount"] / cur["total_revenue"]
        prior_share = (line["prior"] or 0) / cur["prior"]["total_revenue"]
        delta = share - prior_share
        if best is None or abs(delta) > abs(best["delta"]):
            best = {"name": line["name"], "code": line["code"], "amount": line["amount"],
                    "prior": line["prior"] or 0.0, "share": share, "prior_share": prior_share, "delta": delta}
    return best


def _plain_english(cur: dict, cash: float, cash_change: float, ar: dict, ap: dict, close_status: str) -> list[str]:
    month = cur["label"].split()[0]
    prior = cur["prior"]
    prior_month = period_label(cur["prior_period"]).split()[0] if cur["prior_period"] else None
    closed = close_status == "closed"  # a closed month is told in the past tense: its numbers are final
    out: list[str] = []
    rev = cur["total_revenue"]
    sales = f"Sales in {month} were {money(rev)}" if closed else f"Sales so far in {month} are {money(rev)}"
    if prior and prior["total_revenue"]:
        change = rev / prior["total_revenue"] - 1
        word = "up" if change >= 0 else "down"
        out.append(f"{sales}, {word} {pct(abs(change))} from {prior_month} ({money(prior['total_revenue'])}).")
    else:
        out.append(f"{sales}.")
    if rev:
        line = (f"You {'kept' if closed else 'keep'} {pct(cur['gross_margin'])} of every sales dollar after direct costs "
                f"(gross margin).")
        if prior and prior["total_revenue"]:
            points = (cur["gross_margin"] - prior["gross_margin"]) * 100
            if abs(points) >= 0.5:
                word = "down" if points < 0 else "up"
                line = (f"Gross margin {'was' if closed else 'is'} {pct(cur['gross_margin'])}, {word} {abs(points):.1f} "
                        f"points from {pct(prior['gross_margin'])} in {prior_month}.")
                driver = _margin_driver(cur)
                if driver and abs(driver["delta"]) >= 0.005 and (driver["delta"] > 0) == (points < 0):
                    line += (f" The main driver {'was' if closed else 'is'} {driver['name']}: {money(driver['amount'])} "
                             f"this month vs {money(driver['prior'])} last month ({pct(driver['share'])} of sales vs "
                             f"{pct(driver['prior_share'])}).")
            else:
                line = (f"Gross margin {'held' if closed else 'is'} steady at {pct(cur['gross_margin'])} "
                        f"({pct(prior['gross_margin'])} in {prior_month}).")
        out.append(line)
    net = cur["net_income"]
    line = (f"After all costs you {'were' if closed else 'are'} {'ahead' if net >= 0 else 'behind'} by {money(abs(net))} "
            f"in {month}" + (f" ({prior_month}: {money(prior['net_income'])})." if prior else "."))
    if not closed:
        line += f" {month} is not closed yet, so month-end adjustments are still to come."
    out.append(line)
    word = "up" if cash_change >= 0 else "down"
    out.append(f"Cash in the bank is {money(cash)}, {word} {money(abs(cash_change))} over the last 30 days.")
    if ar["invoices"]:
        line = f"Customers owe you {money(ar['total'])} across {len(ar['invoices'])} open invoices"
        late = [i for i in ar["invoices"] if i["days_overdue"] > 0]
        if late:
            oldest = late[0]
            line += (f"; {money(ar['overdue'])} is overdue (oldest: {oldest['customer_name']}, "
                     f"{oldest['days_overdue']} days late).")
        else:
            line += ", none of it overdue."
        out.append(line)
    if ap["bills"]:
        # approved bills and bills still waiting for the client's OK are two different things: name each
        approved = sum(_cents(b["amount"]) for b in ap["bills"] if b["status"] == "approved")
        asked = sum(_cents(b["amount"]) for b in ap["bills"] if b["status"] == "awaiting_authorization")
        if approved and asked:
            head = (f"You have {money(ap['total'])} in open bills: {money(_money(approved))} approved to pay and "
                    f"{money(_money(asked))} waiting for your OK.")
        elif asked:
            head = f"You have {money(ap['total'])} in bills waiting for your OK."
        else:
            head = f"You have {money(ap['total'])} in approved bills waiting to be paid."
        out.append(f"{head} {money(ap['due_7d'])} is due within 7 days.")
    elif len(out) < 5:
        out.append("There are no approved bills waiting to be paid right now.")
    return out[:6]


def overview(client_id) -> dict:
    """FinancialOverview for the demo 'today' and current period."""
    as_of = _today(None)
    period = _period(None)
    acct = _acct_map()
    cur = pnl(client_id, period)
    prior = cur["prior"] or {"total_revenue": 0.0, "net_income": 0.0, "gross_margin": 0.0}
    cash = cash_balance(client_id, as_of)
    cash_change = r2(cash - cash_balance(client_id, add_days(as_of, -30)))

    months = [period]
    for _ in range(5):
        months.append(prev_period(months[-1]))
    months.reverse()
    monthly = []
    for p in months:
        totals = _totals(_pnl_cents(client_id, p, acct), acct)
        end = min(period_bounds(p)[1], as_of) if p == period else period_bounds(p)[1]
        monthly.append({
            "period": p,
            "label": short_label(p),
            "revenue": totals["total_revenue"],
            "cogs": totals["total_cogs"],
            "expenses": totals["total_expenses"],
            "net_income": totals["net_income"],
            "cash_end": cash_balance(client_id, end),
            "gross_margin": totals["gross_margin"],
        })

    # runway: only meaningful when cash has been falling over the trailing three months by more than noise
    # (MATERIAL_BURN of the cash a month); a slow drift would otherwise read as "146 months of runway"
    three_back = months[-4] if len(months) >= 4 else months[0]
    avg_change = (cash - cash_balance(client_id, period_bounds(three_back)[1])) / 3
    runway = round(cash / -avg_change, 1) if cash > 0 and -avg_change > MATERIAL_BURN * cash else None

    ar = ar_view(client_id, as_of)
    ap = ap_view(client_id, as_of)
    closes = _close_rows(client_id)
    close_status = (closes[period].get("status") or "open") if period in closes else "open"
    closed = [p for p, r in closes.items() if r.get("status") == "closed"]
    return {
        "client_id": client_id,
        "as_of": as_of,
        "period": period,
        "period_label": period_label(period),
        "cash": cash,
        "cash_change_30d": cash_change,
        "revenue_mtd": cur["total_revenue"],
        "revenue_prior": prior["total_revenue"],
        "net_income_mtd": cur["net_income"],
        "net_income_prior": prior["net_income"],
        "gross_margin": cur["gross_margin"],
        "gross_margin_prior": prior["gross_margin"],
        "ar_open": ar["total"],
        "ar_overdue": ar["overdue"],
        "ap_open": ap["total"],
        "ap_due_7d": ap["due_7d"],
        "runway_months": runway,
        "monthly": monthly,
        "plain_english": _plain_english(cur, cash, cash_change, ar, ap, close_status),
        "close_status": close_status,
        "last_closed_period": max(closed) if closed else None,
    }
