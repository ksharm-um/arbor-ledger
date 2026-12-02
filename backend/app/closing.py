"""Month-end close mechanics: period locks, reconciliation, close checks, variance analysis, package."""
from __future__ import annotations

from . import accounting
from .config import settings
from .store import store
from .util import days_between, money, next_period, now_iso, period_bounds, period_label, period_of, prev_period, r2, plural


# ───────────────────────── period state ─────────────────────────
def close_row(client_id: str, period: str) -> dict | None:
    return store.first("close_periods", client_id=client_id, period=period)


def is_closed(client_id: str, period: str) -> bool:
    row = close_row(client_id, period)
    return bool(row and row.get("status") == "closed")


def posting_date(client_id: str, desired: str) -> str:
    """Closed periods are locked: push the posting date to the first day of the next open period."""
    period = period_of(desired)
    if not is_closed(client_id, period):
        return desired
    for _ in range(24):
        period = next_period(period)
        if not is_closed(client_id, period):
            return f"{period}-01"
    return desired


def update_close(close_id: str, **changes) -> dict:
    return store.update("close_periods", close_id, **changes)


# ───────────────────────── exceptions ─────────────────────────
def add_exception(close_id: str, *, kind: str, title: str, detail: str, amount: float | None, ref_id: str | None) -> dict:
    close = store.get("close_periods", close_id)
    exceptions = [dict(e) for e in close.get("exceptions") or []]
    for e in exceptions:
        if e.get("kind") == kind and e.get("ref_id") == ref_id:
            return e
    exc = {"id": f"EXC-{len(exceptions) + 1:02d}", "kind": kind, "title": title, "detail": detail,
           "amount": amount, "status": "open", "resolution": None, "ref_id": ref_id}
    exceptions.append(exc)
    update_close(close_id, exceptions=exceptions)
    return exc


def resolve_exception(close_id: str, *, ref_id: str, kind: str | None = None, resolution: str) -> None:
    close = store.get("close_periods", close_id)
    exceptions = [dict(e) for e in close.get("exceptions") or []]
    changed = False
    for e in exceptions:
        if e.get("ref_id") == ref_id and (kind is None or e.get("kind") == kind) and e.get("status") == "open":
            e["status"] = "resolved"
            e["resolution"] = resolution
            changed = True
    if changed:
        update_close(close_id, exceptions=exceptions)


def find_duplicate(txn: dict) -> dict | None:
    """Another transaction with the same description and amount within three days (possible double charge)."""
    for other in store.find("bank_txns", client_id=txn["client_id"]):
        if other["id"] == txn["id"]:
            continue
        if (other.get("description") == txn.get("description") and r2(other.get("amount")) == r2(txn.get("amount"))
                and abs(days_between(str(other.get("date")), str(txn.get("date")))) <= 3
                and other.get("status") in ("matched", "categorized")):
            return other
    return None


# ───────────────────────── pending (proposed) entries ─────────────────────────
def pending_entries(wf: dict) -> list[dict]:
    ids = (wf.get("context") or {}).get("pending_entry_ids") or []
    rows = [store.get("journal_entries", i) for i in ids]
    return [r for r in rows if r and r.get("status") == "proposed"]


def _cash_delta(entries: list[dict]) -> float:
    return r2(sum(float(l.get("debit") or 0) - float(l.get("credit") or 0)
                  for e in entries for l in e.get("lines") or [] if str(l.get("account_code")) == "1000"))


def reconciliation(client_id: str, period: str, pending: list[dict] | None = None) -> dict:
    rec = accounting.reconcile(client_id, period)
    out = {k: rec[k] for k in ("bank_balance", "book_balance", "difference", "matched", "unmatched", "auto_categorized")}
    if pending:
        out["book_balance"] = r2(out["book_balance"] + _cash_delta(pending))
        out["difference"] = r2(out["bank_balance"] - out["book_balance"])
    return out


def unmatched_txns(client_id: str, period: str) -> list[dict]:
    return [t for t in store.find("bank_txns", client_id=client_id)
            if str(t.get("date"))[:7] == period and t.get("status") in ("unmatched", "needs_explanation")]


def entry_for_txn(txn_id: str) -> dict | None:
    for e in store.find("journal_entries", source_type="bank_txn", source_id=txn_id):
        if e.get("status") in ("proposed", "posted"):
            return e
    return None


# ───────────────────────── variance & checks ─────────────────────────
def variances_pro_forma(client_id: str, period: str, pending: list[dict]) -> list[dict]:
    """Current vs prior month per P&L account, including entries that will post at sign-off."""
    rows = {str(r["code"]): dict(r) for r in accounting.variance(client_id, period)}
    for entry in pending:
        for line in entry.get("lines") or []:
            code = str(line.get("account_code"))
            try:
                acct = accounting.account(code)
            except Exception:
                continue
            if acct["type"] not in ("revenue", "cogs", "expense"):
                continue
            delta = float(line.get("debit") or 0) - float(line.get("credit") or 0)
            if acct["type"] == "revenue":
                delta = -delta
            row = rows.setdefault(code, {"code": code, "name": acct["name"], "current": 0.0, "prior": 0.0,
                                         "change": 0.0, "change_pct": None, "flagged": False, "comment": None})
            row["current"] = r2(float(row.get("current") or 0) + delta)
    out = []
    for row in rows.values():
        current, prior = float(row.get("current") or 0), float(row.get("prior") or 0)
        change = r2(current - prior)
        pct_change = round(change / abs(prior), 4) if prior else None
        row.update(current=r2(current), prior=r2(prior), change=change, change_pct=pct_change,
                   flagged=bool(abs(change) >= 500 and (pct_change is None or abs(pct_change) >= 0.15)),
                   comment=row.get("comment"))
        out.append(row)
    return sorted(out, key=lambda r: str(r["code"]))


def run_checks(wf: dict) -> dict:
    """Deterministic close checklist. Stored on the close record and returned to the Controller bot."""
    ctx = wf.get("context") or {}
    client_id, period = wf["client_id"], ctx["period"]
    close = store.get("close_periods", ctx["close_id"])
    pending = pending_entries(wf)
    rec = reconciliation(client_id, period, pending)
    checks: list[dict] = []

    def add(key: str, label: str, status: str, detail: str) -> None:
        checks.append({"key": key, "label": label, "status": status, "detail": detail})

    add("bank_rec", "Bank reconciliation", "pass" if abs(rec["difference"]) < 0.01 else "fail",
        (f"Bank {money(rec['bank_balance'])} = books {money(rec['book_balance'])} once {len(pending)} proposed entries post."
         if abs(rec["difference"]) < 0.01 else
         f"Bank {money(rec['bank_balance'])} vs books {money(rec['book_balance'])}: {money(rec['difference'])} unexplained."))
    open_txns = [t for t in unmatched_txns(client_id, period) if not entry_for_txn(t["id"])]
    add("uncategorized_txns", "Every bank transaction categorized", "pass" if not open_txns else "fail",
        "All bank feed transactions have an entry." if not open_txns
        else f"{plural(len(open_txns), 'transaction')} still {'has' if len(open_txns) == 1 else 'have'} no entry: " + ", ".join(t["id"] for t in open_txns[:5]))
    tb = accounting.trial_balance(client_id, period_bounds(period)[1])
    add("trial_balance", "Trial balance", "pass" if tb["balanced"] else "fail",
        f"Debits {money(tb['total_debit'])} = credits {money(tb['total_credit'])}." if tb["balanced"]
        else f"Out of balance: debits {money(tb['total_debit'])} vs credits {money(tb['total_credit'])}.")
    unbalanced = [e["id"] for e in pending
                  if r2(sum(float(l.get("debit") or 0) for l in e["lines"])) != r2(sum(float(l.get("credit") or 0) for l in e["lines"]))]
    add("entries_balanced", "Proposed entries balance", "pass" if not unbalanced else "fail",
        f"{len(pending)} proposed entries, each balanced." if not unbalanced else "Unbalanced: " + ", ".join(unbalanced))
    scheduled = [r for r in store.find("recurring", client_id=client_id) if r.get("active") in (True, 1, "TRUE", "true", None)]
    done_kinds = set(ctx.get("adjustments") or [])
    missing = [r["kind"] for r in scheduled if r["kind"] not in done_kinds]
    add("recurring", "Scheduled adjustments proposed", "pass" if not missing else "warn",
        f"{len(scheduled)} scheduled adjustments proposed (depreciation, prepaid, accruals)." if not missing
        else "Missing: " + ", ".join(missing))
    bal = accounting.balances(client_id, start=period_bounds(period)[0], end=period_bounds(period)[1])
    uncategorized = r2(bal.get("6990", 0))
    add("uncategorized_balance", "Nothing left in Uncategorized", "pass" if abs(uncategorized) < 0.01 else "warn",
        "6990 Uncategorized Expense is zero for the period." if abs(uncategorized) < 0.01
        else f"{money(uncategorized)} sits in 6990 Uncategorized Expense.")
    explanations = [store.get("approvals", a) for a in ctx.get("explain_approval_ids") or []]
    explanations = [a for a in explanations if a]
    waiting = [a for a in explanations if a.get("status") == "pending"]
    unrecognized = [a for a in explanations if a.get("status") == "rejected"]
    if explanations:
        add("client_explanations", "Client explanations received",
            "fail" if unrecognized else ("pending" if waiting else "pass"),
            (f"The client does not recognize {plural(len(unrecognized), 'transaction')} - treat as possible fraud." if unrecognized
             else f"{len(waiting)} still waiting on the client." if waiting
             else f"{plural(len(explanations), 'transaction')} explained by the client and categorized."))
    exceptions = close.get("exceptions") or []
    dupes = [e for e in exceptions if e.get("kind") == "duplicate" and e.get("status") == "open"]
    if dupes:
        add("duplicates", "Possible duplicate charges", "warn",
            "; ".join(f"{e['title']} ({money(e['amount'] or 0)})" for e in dupes) + " - recommend disputing with the vendor.")
    ar = accounting.ar_view(client_id, period_bounds(period)[1])
    all_bal = accounting.balances(client_id, end=period_bounds(period)[1])
    ar_diff = r2(float(ar.get("total") or 0) - float(all_bal.get("1100", 0)))
    add("ar_subledger", "Receivables subledger ties to the ledger", "pass" if abs(ar_diff) < 0.01 else "warn",
        f"Open invoices {money(ar.get('total') or 0)} = account 1100." if abs(ar_diff) < 0.01
        else f"Open invoices {money(ar.get('total') or 0)} differ from account 1100 by {money(ar_diff)}.")
    ap_total = r2(sum(float(b.get("amount") or 0) for b in store.find("bills", client_id=client_id)
                      if b.get("status") not in ("paid", "rejected")
                      and (store.get("journal_entries", b.get("entry_id")) or {}).get("status") == "posted"))
    ap_diff = r2(ap_total - float(all_bal.get("2000", 0)))
    add("ap_subledger", "Payables subledger ties to the ledger", "pass" if abs(ap_diff) < 0.01 else "warn",
        f"Unpaid bills {money(ap_total)} = account 2000." if abs(ap_diff) < 0.01
        else f"Unpaid bills {money(ap_total)} differ from account 2000 by {money(ap_diff)}.")

    old = {str(v.get("code")): v.get("comment") for v in close.get("variances") or []}
    variances = variances_pro_forma(client_id, period, pending)
    for v in variances:
        if not v.get("comment") and old.get(str(v["code"])):
            v["comment"] = old[str(v["code"])]
    update_close(close["id"], checklist=checks, variances=variances, reconciliation=rec)
    return {"checklist": checks, "variances": variances, "reconciliation": rec, "exceptions": close.get("exceptions") or []}


def top_vendor_for(client_id: str, code: str, period: str) -> str | None:
    """Largest vendor booked to an account in a period (used to ground variance comments)."""
    totals: dict[str, float] = {}
    for bill in store.find("bills", client_id=client_id):
        if str(bill.get("category_code")) == str(code) and str(bill.get("invoice_date"))[:7] == period:
            totals[bill["vendor_name"]] = totals.get(bill["vendor_name"], 0) + float(bill.get("amount") or 0)
    return max(totals, key=totals.get) if totals else None  # type: ignore[arg-type]


def variance_comment(client_id: str, period: str, row: dict) -> str:
    direction = "up" if row["change"] > 0 else "down"
    pct_text = f" ({abs(row['change_pct']):.0%})" if row.get("change_pct") is not None else ""
    vendor = top_vendor_for(client_id, row["code"], period)
    cause = f" - mostly {vendor} invoices" if vendor else ""
    return (f"{row['name']} is {direction} {money(abs(row['change']))}{pct_text} vs {period_label(prev_period(period))}"
            f"{cause}.")


# ───────────────────────── package & commentary ─────────────────────────
def build_package(client_id: str, period: str) -> dict:
    end = period_bounds(period)[1]
    return {"pnl": accounting.pnl(client_id, period), "balance_sheet": accounting.balance_sheet(client_id, end),
            "cash_flow": accounting.cash_flow(client_id, period)}


def default_commentary(client_id: str, period: str, pending: list[dict] | None = None) -> list[str]:
    """Plain-English owner summary computed from the numbers (used by the simulated driver)."""
    pnl = accounting.pnl(client_id, period)
    label, prior_label = period_label(period), period_label(prev_period(period))
    adj_expense = 0.0
    for entry in pending or []:
        for line in entry.get("lines") or []:
            try:
                acct = accounting.account(str(line["account_code"]))
            except Exception:
                continue
            if acct["type"] in ("expense", "cogs"):
                adj_expense += float(line.get("debit") or 0) - float(line.get("credit") or 0)
    net = r2(pnl["net_income"] - adj_expense)
    bullets = []
    prior = pnl.get("prior") or {}
    if prior.get("total_revenue"):
        change = (pnl["total_revenue"] - prior["total_revenue"]) / abs(prior["total_revenue"])
        bullets.append(f"Revenue was {money(pnl['total_revenue'])} in {label}, {'up' if change >= 0 else 'down'} "
                       f"{abs(change):.1%} from {prior_label}.")
    else:
        bullets.append(f"Revenue was {money(pnl['total_revenue'])} in {label}.")
    margin = pnl["gross_margin"]
    if prior.get("gross_margin") is not None and prior.get("total_revenue"):
        driver = None
        for line in sorted(pnl.get("cogs") or [], key=lambda l: (l["amount"] - (l.get("prior") or 0)), reverse=True):
            if (line["amount"] - (line.get("prior") or 0)) > 0:
                driver = line
                break
        delta_pts = (margin - prior["gross_margin"]) * 100
        text = (f"Gross margin was {margin:.1%}, {'up' if delta_pts >= 0 else 'down'} {abs(delta_pts):.1f} points "
                f"from {prior['gross_margin']:.1%}")
        if driver and delta_pts < 0:
            text += f" - mainly {driver['name'].lower()} costs, up {money(driver['amount'] - (driver.get('prior') or 0))}"
        bullets.append(text + ".")
    else:
        bullets.append(f"Gross margin was {margin:.1%}.")
    bullets.append(f"Profit for the month was {money(net)}" + (f" versus {money(prior['net_income'])} in {prior_label}." if prior else "."))
    end = period_bounds(period)[1]
    # pro forma: include the cash effect of entries that post at sign-off (e.g. a client-explained bank payment)
    cash = r2(accounting.balances(client_id, end=end).get("1000", 0) + _cash_delta(pending or []))
    ar = accounting.ar_view(client_id, end)
    ap = accounting.ap_view(client_id, end)
    bullets.append(f"Cash ended the month at {money(cash)}. Customers owe you {money(ar.get('total') or 0)}"
                   + (f" ({money(ar['overdue'])} overdue)" if ar.get("overdue") else "")
                   + f" and you owe vendors {money(ap.get('total') or 0)}.")
    if pending:
        bullets.append(f"We booked {len(pending)} month-end entries (such as depreciation, insurance used up and wages "
                       f"earned but not yet paid) so {label} reflects what really happened.")
    if ar.get("overdue"):
        bullets.append(f"Worth a nudge: {money(ar['overdue'])} of customer invoices are past due.")
    bullets.append("Management reports prepared by Arbor Ledger. Not audited.")
    return bullets


def stamp_closed(close_id: str, signed_off_by: str) -> dict:
    return update_close(close_id, signed_off_by=signed_off_by, signed_off_at=now_iso())


def demo_period() -> str:
    return str(settings.demo_period)
