"""Shared data + accounting records: an Excel (.xlsx) workbook with a single writer.

Design (blueprint section 07):
  * The workbook is the single source of truth. It is loaded into memory at boot.
  * Every mutation goes through this module under one lock ("single writer"); a background
    writer thread rewrites the whole workbook when something changed. Saves are serialized, and each
    save also refreshes a last good copy (arbor_ledger.bak.xlsx), so a crash in the middle of a rewrite
    never costs more than the last few changes.
  * Bots never touch this module directly - they call tools, tools call services, services
    call the store ("no direct bot writes").
  * A derived "general_ledger" sheet (one row per journal line) is written for humans opening
    the workbook in Excel; it is not read back.

Rows are plain dicts. Treat rows returned by get/all/find as READ-ONLY and mutate only via
insert/update/delete so the dirty flag and listeners fire.
"""
from __future__ import annotations

import io
import json
import logging
import os
import threading
import time
from pathlib import Path
from typing import Any, Callable, Iterable

from openpyxl import Workbook, load_workbook

log = logging.getLogger("arbor.store")

# table -> (id prefix, zero-pad width, first number, columns, json columns)
TABLES: dict[str, dict[str, Any]] = {
    "clients": dict(prefix="CL", width=3, start=1, json={"engagement", "setup"}, columns=[
        "id", "name", "industry", "city", "owner_name", "owner_email", "phone", "engagement", "controller_id",
        "monthly_fee", "onboarded_at", "status", "health", "fiscal_year_end", "setup", "opening_bank_balance"]),
    "users": dict(prefix="U", width=3, start=1, json=set(), columns=[
        "id", "name", "email", "role", "title", "client_id", "initials", "phone"]),
    "connections": dict(prefix="CON", width=3, start=1, json=set(), columns=[
        "id", "client_id", "kind", "provider", "label", "status", "last_sync"]),
    # chart of accounts is firm-standard and shared by every client; id == code
    "accounts": dict(prefix="ACC", width=4, start=1, json=set(), columns=[
        "id", "code", "name", "type", "normal", "description"]),
    "vendors": dict(prefix="V", width=3, start=1, json=set(), columns=[
        "id", "client_id", "name", "category_hint", "default_account", "bank_last4", "bank_verified", "w9_on_file",
        "payment_terms", "phone", "email", "notes"]),
    "customers": dict(prefix="C", width=3, start=1, json=set(), columns=[
        "id", "client_id", "name", "email", "terms"]),
    "bank_txns": dict(prefix="TXN", width=5, start=1, json=set(), columns=[
        "id", "client_id", "date", "period", "description", "amount", "account", "status", "matched_entry_id",
        "suggested_account", "explanation", "source"]),
    "journal_entries": dict(prefix="JE", width=5, start=1, json={"lines"}, columns=[
        "id", "client_id", "date", "period", "memo", "lines", "status", "source_type", "source_id", "workflow_id",
        "created_by", "approved_by", "policy_version", "rule_id", "created_at", "posted_at"]),
    "bills": dict(prefix="BILL", width=4, start=1, json=set(), columns=[
        "id", "client_id", "vendor_id", "vendor_name", "invoice_number", "invoice_date", "due_date", "amount",
        "currency", "description", "category_code", "category_name", "status", "document_id", "workflow_id",
        "entry_id", "payment_entry_id", "paid_at", "payment_ref", "payment_method", "remit_bank_last4",
        "action_hash", "created_at"]),
    "invoices": dict(prefix="INV", width=4, start=1, json=set(), columns=[
        "id", "client_id", "customer_id", "customer_name", "number", "issue_date", "due_date", "amount", "balance",
        "status", "last_reminder_at", "entry_id"]),
    "payroll_runs": dict(prefix="PR", width=3, start=1, json=set(), columns=[
        "id", "client_id", "pay_date", "period_start", "period_end", "gross", "taxes", "net", "employees",
        "status", "entry_id"]),
    "recurring": dict(prefix="REC", width=3, start=1, json=set(), columns=[
        "id", "client_id", "kind", "memo", "debit_account", "credit_account", "amount", "active", "rationale"]),
    "firm_invoices": dict(prefix="FI", width=4, start=1, json=set(), columns=[
        "id", "client_id", "period", "description", "amount", "status", "due_date", "paid_at"]),
    # txn_id: the bank line a requested receipt supports
    "documents": dict(prefix="DOC", width=4, start=1001, json={"extracted", "flags"}, columns=[
        "id", "client_id", "filename", "mime", "size", "path", "uploaded_by", "uploaded_at", "kind", "status",
        "extracted", "workflow_id", "flags", "text", "sample_id", "txn_id"]),
    "close_periods": dict(prefix="CLOSE", width=3, start=1, json={
        "checklist", "exceptions", "variances", "adjusting_entry_ids", "reconciliation", "commentary", "package"},
        columns=["id", "client_id", "period", "status", "workflow_id", "checklist", "exceptions", "variances",
                 "adjusting_entry_ids", "reconciliation", "signed_off_by", "signed_off_at", "commentary", "package",
                 "published_at"]),
    "workflows": dict(prefix="WF", width=4, start=2001, json={"steps", "context"}, columns=[
        "id", "type", "client_id", "title", "status", "stage", "steps", "created_at", "updated_at", "created_by",
        "subject_type", "subject_id", "amount", "risk", "driver", "context", "lease_owner", "lease_expires_at",
        "error"]),
    "tasks": dict(prefix="TSK", width=5, start=1, json=set(), columns=[
        "id", "workflow_id", "client_id", "bot", "stage", "title", "status", "parent_task_id", "attempts",
        "lease_expires_at", "created_at", "updated_at", "result_summary", "instruction"]),
    # title = the firm's voice; client_title = the client's voice (client-visible events); waiting_on = whose move
    # it is after the event: bots | employee | client | blocked | None
    "events": dict(prefix="EVT", width=6, start=1, json={"evidence_refs", "meta"}, columns=[
        "id", "ts", "workflow_id", "client_id", "actor_type", "actor", "kind", "title", "detail", "to_bot", "tool",
        "verdict", "evidence_refs", "client_visible", "meta", "client_title", "waiting_on"]),
    "approvals": dict(prefix="APR", width=4, start=1, json={"evidence", "action", "options", "decision"}, columns=[
        "id", "workflow_id", "client_id", "kind", "audience", "title", "summary", "recommendation", "impact",
        "policy", "guardrail_class", "status", "requested_by", "requested_at", "decided_by", "decided_at",
        "decision_note", "evidence", "action", "action_version", "options", "amount", "due_date", "decision",
        "stage"]),
    "messages": dict(prefix="MSG", width=5, start=1, json=set(), columns=[
        "id", "client_id", "from_type", "from_name", "body", "at", "read_by_client", "read_by_firm", "workflow_id",
        "kind"]),
    "meetings": dict(prefix="MTG", width=4, start=1, json=set(), columns=[
        "id", "client_id", "title", "start", "end", "with_name", "status", "topic", "created_at"]),
    "memory": dict(prefix="MEM", width=4, start=1, json=set(), columns=[
        "id", "client_id", "kind", "note", "created_by", "created_at"]),
    "policies": dict(prefix="POL", width=3, start=1, json=set(), columns=[
        "id", "code", "title", "klass", "description", "threshold", "unit", "enabled"]),
    "rules": dict(prefix="RULE", width=3, start=1, json={"condition", "action", "test_results", "history"}, columns=[
        "id", "scope", "client_id", "title", "description", "condition", "action", "status", "version",
        "feedback_id", "proposed_by", "approved_by", "created_at", "published_at", "times_applied", "test_results",
        "history", "workflow_id"]),
    "feedback": dict(prefix="FB", width=4, start=1, json={"before", "after", "context"}, columns=[
        "id", "workflow_id", "client_id", "kind", "summary", "before", "after", "by", "at", "status", "rule_id",
        "context"]),
    "webhook_log": dict(prefix="WH", width=5, start=1, json=set(), columns=[
        "id", "ts", "direction", "event", "target", "status_code", "ok", "latency_ms", "workflow_id", "detail",
        "driver", "routine"]),
    "business_changes": dict(prefix="BC", width=4, start=1, json=set(), columns=[
        "id", "client_id", "type", "details", "effective_date", "status", "created_at", "created_by"]),
}

GL_SHEET = "general_ledger"
GL_COLUMNS = ["entry_id", "client_id", "date", "period", "status", "account_code", "account_name", "debit",
              "credit", "memo", "source_type", "source_id", "workflow_id", "created_by", "approved_by"]


class Store:
    def __init__(self, path: Path):
        self.path = Path(path)
        self._lock = threading.RLock()
        self._save_lock = threading.Lock()  # one workbook save at a time (writer thread and request threads)
        self._data: dict[str, list[dict]] = {t: [] for t in TABLES}
        self._index: dict[str, dict[str, dict]] = {t: {} for t in TABLES}
        self._counters: dict[str, int] = {}
        self._dirty = False
        self._writer: threading.Thread | None = None
        self._stop = threading.Event()
        self._listeners: list[Callable[[str, str, dict], None]] = []
        self.last_saved_at: float | None = None

    # ------------------------------------------------------------------ load / save
    def exists(self) -> bool:
        return self.path.exists()

    @property
    def backup_path(self) -> Path:
        """The last good copy, rewritten after every successful save: data/arbor_ledger.bak.xlsx."""
        return self.path.with_name(f"{self.path.stem}.bak{self.path.suffix}")

    def load(self, path: Path | None = None) -> None:
        """Read the workbook (or the given copy of it) into memory (no-op if the file does not exist)."""
        source = Path(path) if path else self.path
        with self._lock:
            self._data = {t: [] for t in TABLES}
            self._index = {t: {} for t in TABLES}
            self._counters = {}
            if not source.exists():
                return
            wb = load_workbook(source, read_only=True, data_only=True)
            for table, spec in TABLES.items():
                if table not in wb.sheetnames:
                    continue
                ws = wb[table]
                rows = ws.iter_rows(values_only=True)
                try:
                    header = [str(h) if h is not None else "" for h in next(rows)]
                except StopIteration:
                    continue
                json_cols = spec["json"]
                for raw in rows:
                    if raw is None or all(v is None for v in raw):
                        continue
                    row: dict[str, Any] = {}
                    for col, value in zip(header, raw):
                        if not col:
                            continue
                        if col in json_cols and isinstance(value, str):
                            try:
                                value = json.loads(value)
                            except Exception:
                                pass
                        row[col] = value
                    for col in spec["columns"]:
                        row.setdefault(col, None)
                    if row.get("id") is None:
                        continue
                    row["id"] = str(row["id"])
                    self._data[table].append(row)
                    self._index[table][row["id"]] = row
            wb.close()
            self._dirty = False

    def _snapshot(self) -> dict[str, list[dict]]:
        with self._lock:
            self._dirty = False
            return {t: [dict(r) for r in rows] for t, rows in self._data.items()}

    def workbook_bytes(self) -> bytes:
        """The workbook as the data stands now, built in memory (Firm admin's download). Never the file on disk, which
        the writer may be rewriting at that moment; the pending save is left as it is."""
        with self._lock:
            snap = {t: [dict(r) for r in rows] for t, rows in self._data.items()}
        return self._render(snap)

    def _write_workbook(self) -> None:
        data = self._render(self._snapshot())
        self.path.parent.mkdir(parents=True, exist_ok=True)
        # Build the whole workbook in memory, then write it in one go. (Rename-into-place makes file-sync
        # services such as iCloud Drive keep "arbor_ledger 2.xlsx" conflict copies when the repo lives in a
        # synced folder, so the file is rewritten in place instead.) The same bytes then refresh the last good
        # copy: while the workbook is being rewritten the copy still holds the previous save, and while the copy
        # is being rewritten the workbook is already complete, so one of the two is always readable.
        self._write_file(self.path, data)
        self._write_file(self.backup_path, data)
        self.last_saved_at = time.time()

    def _render(self, snap: dict[str, list[dict]]) -> bytes:
        """A snapshot of the tables (plus the derived general_ledger sheet) as .xlsx bytes."""
        wb = Workbook(write_only=True)
        accounts = {a["code"]: a["name"] for a in snap.get("accounts", [])}
        for table, spec in TABLES.items():
            ws = wb.create_sheet(table)
            cols = spec["columns"]
            ws.append(cols)
            json_cols = spec["json"]
            for row in snap[table]:
                out = []
                for col in cols:
                    value = row.get(col)
                    if value is not None and (col in json_cols or isinstance(value, (dict, list))):
                        value = json.dumps(value, default=str)
                    out.append(value)
                ws.append(out)
        gl = wb.create_sheet(GL_SHEET)
        gl.append(GL_COLUMNS)
        for je in snap.get("journal_entries", []):
            for line in je.get("lines") or []:
                gl.append([
                    je.get("id"), je.get("client_id"), je.get("date"), je.get("period"), je.get("status"),
                    line.get("account_code"), line.get("account_name") or accounts.get(line.get("account_code")),
                    line.get("debit") or 0, line.get("credit") or 0, line.get("memo") or je.get("memo"),
                    je.get("source_type"), je.get("source_id"), je.get("workflow_id"), je.get("created_by"),
                    je.get("approved_by"),
                ])
        buffer = io.BytesIO()
        wb.save(buffer)
        return buffer.getvalue()

    @staticmethod
    def _write_file(path: Path, data: bytes) -> None:
        with open(path, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())

    def flush(self) -> None:
        """Synchronously write the workbook if anything changed (one save at a time)."""
        with self._save_lock:
            if not self._dirty:
                return
            try:
                self._write_workbook()
            except Exception as exc:  # keep serving from memory; retry on next tick
                with self._lock:
                    self._dirty = True
                log.error("workbook write failed: %r", exc)

    def start_writer(self, interval: float = 0.8) -> None:
        if self._writer and self._writer.is_alive():
            return
        self._stop.clear()

        def loop() -> None:
            while not self._stop.wait(interval):
                self.flush()
            self.flush()

        self._writer = threading.Thread(target=loop, name="xlsx-single-writer", daemon=True)
        self._writer.start()

    def stop_writer(self) -> None:
        self._stop.set()
        if self._writer:
            self._writer.join(timeout=10)
        self.flush()

    # ------------------------------------------------------------------ helpers
    def lock(self) -> threading.RLock:
        """Use `with store.lock():` to make a multi-step mutation atomic."""
        return self._lock

    def on_change(self, fn: Callable[[str, str, dict], None]) -> None:
        """fn(table, op, row) is called after every insert/update/delete."""
        self._listeners.append(fn)

    def _notify(self, table: str, op: str, row: dict) -> None:
        for fn in self._listeners:
            try:
                fn(table, op, row)
            except Exception as exc:
                print(f"[store] listener error: {exc!r}")

    def next_id(self, table: str) -> str:
        spec = TABLES[table]
        with self._lock:
            if table not in self._counters:
                highest = spec["start"] - 1
                for row in self._data[table]:
                    tail = str(row["id"]).rsplit("-", 1)[-1]
                    if tail.isdigit():
                        highest = max(highest, int(tail))
                self._counters[table] = highest
            self._counters[table] += 1
            return f"{spec['prefix']}-{self._counters[table]:0{spec['width']}d}"

    # ------------------------------------------------------------------ reads
    def all(self, table: str) -> list[dict]:
        with self._lock:
            return list(self._data[table])

    def get(self, table: str, row_id: str | None) -> dict | None:
        if row_id is None:
            return None
        with self._lock:
            return self._index[table].get(str(row_id))

    def find(self, table: str, **eq) -> list[dict]:
        with self._lock:
            return [r for r in self._data[table] if all(r.get(k) == v for k, v in eq.items())]

    def where(self, table: str, pred: Callable[[dict], bool]) -> list[dict]:
        with self._lock:
            return [r for r in self._data[table] if pred(r)]

    def first(self, table: str, **eq) -> dict | None:
        with self._lock:
            for r in self._data[table]:
                if all(r.get(k) == v for k, v in eq.items()):
                    return r
        return None

    def count(self, table: str, **eq) -> int:
        return len(self.find(table, **eq)) if eq else len(self._data[table])

    # ------------------------------------------------------------------ writes
    def insert(self, table: str, row: dict) -> dict:
        spec = TABLES[table]
        with self._lock:
            new = {col: None for col in spec["columns"]}
            new.update(row)
            if not new.get("id"):
                new["id"] = self.next_id(table)
            new["id"] = str(new["id"])
            if new["id"] in self._index[table]:
                raise ValueError(f"duplicate id {new['id']} in {table}")
            self._data[table].append(new)
            self._index[table][new["id"]] = new
            self._dirty = True
        self._notify(table, "insert", new)
        return new

    def insert_many(self, table: str, rows: Iterable[dict]) -> list[dict]:
        return [self.insert(table, r) for r in rows]

    def update(self, table: str, row_id: str, **changes) -> dict:
        with self._lock:
            row = self._index[table].get(str(row_id))
            if row is None:
                raise KeyError(f"{table}:{row_id} not found")
            row.update(changes)
            self._dirty = True
        self._notify(table, "update", row)
        return row

    def delete(self, table: str, row_id: str) -> bool:
        with self._lock:
            row = self._index[table].pop(str(row_id), None)
            if row is None:
                return False
            self._data[table] = [r for r in self._data[table] if r is not row]
            self._dirty = True
        self._notify(table, "delete", row)
        return True

    def clear(self) -> None:
        with self._lock:
            self._data = {t: [] for t in TABLES}
            self._index = {t: {} for t in TABLES}
            self._counters = {}
            self._dirty = True


from .config import WORKBOOK_PATH  # noqa: E402

store = Store(WORKBOOK_PATH)
