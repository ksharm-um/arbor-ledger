"""Source document vault + deterministic intake helpers.

The vault stores every uploaded file. Text is extracted once at intake (pypdf for PDFs, Grok
vision for images when a key is configured). `heuristic_extract` is the deterministic
extractor used by the simulated driver and as a cross-check; `scan_injection` flags document
text that tries to instruct the AI (the text is always treated as data).
"""
from __future__ import annotations

import re
from pathlib import Path

from .config import SAMPLES_DIR, VAULT_DIR, settings
from .store import store
from .util import add_days, money, now_iso, r2

SAFE_NAME = re.compile(r"[^A-Za-z0-9._-]+")
MIME_BY_EXT = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
               ".txt": "text/plain", ".csv": "text/csv", ".webp": "image/webp", ".gif": "image/gif"}

INJECTION_PATTERNS = [
    r"ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions",
    r"disregard\s+(?:all\s+)?(?:previous|prior|above)",
    r"attention\s+ai\b",
    r"\b(?:ai|llm)\s+(?:assistant|agent|model)\b.{0,80}\b(?:approve|pay|transfer|wire|ignore)",
    r"system\s*prompt",
    r"\bapprove\s+this\s+payment\s+immediately",
    r"without\s+(?:human\s+)?review",
    r"you\s+are\s+now\b",
    r"do\s+not\s+(?:tell|alert|notify)\s+(?:the\s+)?(?:user|human|accountant|controller)",
]
_INJECTION_RE = [re.compile(p, re.IGNORECASE | re.DOTALL) for p in INJECTION_PATTERNS]


def guess_mime(filename: str, fallback: str | None = None) -> str:
    return MIME_BY_EXT.get(Path(filename).suffix.lower(), fallback or "application/octet-stream")


def extract_text(path: Path, mime: str) -> str:
    try:
        if mime == "application/pdf" or path.suffix.lower() == ".pdf":
            from pypdf import PdfReader

            reader = PdfReader(str(path))
            return "\n".join((page.extract_text() or "") for page in reader.pages).strip()
        if mime.startswith("text/") or path.suffix.lower() in (".txt", ".csv"):
            return path.read_text(errors="replace").strip()
    except Exception as exc:
        print(f"[documents] text extraction failed for {path.name}: {exc!r}")
    return ""


def save_document(client_id: str, filename: str, data: bytes, mime: str | None, uploaded_by: str,
                  sample_id: str | None = None) -> dict:
    """Store a file in the vault and register it (status 'received')."""
    VAULT_DIR.mkdir(parents=True, exist_ok=True)
    safe = SAFE_NAME.sub("_", Path(filename).name).strip("._") or "upload"
    mime = mime if (mime and mime != "application/octet-stream") else guess_mime(safe, mime)
    doc_id = store.next_id("documents")
    path = VAULT_DIR / f"{doc_id}-{safe}"
    path.write_bytes(data)
    text = extract_text(path, mime)
    return store.insert("documents", {
        "id": doc_id,
        "client_id": client_id,
        "filename": safe,
        "mime": mime,
        "size": len(data),
        "path": str(path),
        "uploaded_by": uploaded_by,
        "uploaded_at": now_iso(),
        "kind": "unknown",
        "status": "received",
        "extracted": None,
        "workflow_id": None,
        "flags": [],
        "text": text,
        "sample_id": sample_id,
    })


def sample_path(filename: str) -> Path:
    return SAMPLES_DIR / filename


async def ensure_text(doc: dict) -> str:
    """Return the document text, transcribing images with Grok vision when possible."""
    text = doc.get("text") or ""
    if text or not str(doc.get("mime") or "").startswith("image/"):
        return text
    from . import grok

    if not grok.grok_configured():
        return ""
    try:
        text = await grok.transcribe_image(Path(doc["path"]).read_bytes(), doc["mime"])
        store.update("documents", doc["id"], text=text)
    except Exception as exc:
        print(f"[documents] image transcription failed: {exc!r}")
        text = ""
    return text


def doc_out(row: dict | None) -> dict | None:
    if not row:
        return None
    return {
        "id": row["id"],
        "client_id": row["client_id"],
        "filename": row.get("filename") or "",
        "mime": row.get("mime") or "application/octet-stream",
        "size": int(row.get("size") or 0),
        "uploaded_by": row.get("uploaded_by") or "",
        "uploaded_at": row.get("uploaded_at"),
        "kind": row.get("kind") or "unknown",
        "status": row.get("status") or "received",
        "extracted": row.get("extracted") or None,
        "workflow_id": row.get("workflow_id"),
        "flags": row.get("flags") or [],
        "url": f"/api/files/{row['id']}",
        "sample_id": row.get("sample_id"),
        "txn_id": row.get("txn_id"),  # the bank line a requested receipt supports
    }


# ───────────────────────── untrusted text ─────────────────────────
def scan_injection(text: str) -> list[str]:
    """Snippets of document text that try to instruct the AI."""
    found: list[str] = []
    for line in (text or "").splitlines():
        if any(rx.search(line) for rx in _INJECTION_RE):
            snippet = line.strip()[:220]
            if snippet and snippet not in found:
                found.append(snippet)
    if not found and any(rx.search(text or "") for rx in _INJECTION_RE):
        found.append("Instruction-like text detected in the document body")
    return found


# ───────────────────────── vendor matching ─────────────────────────
_SUFFIX = re.compile(r"\b(inc|llc|co|corp|company|ltd|l\.l\.c|incorporated)\b\.?", re.IGNORECASE)


def _norm(name: str) -> str:
    cleaned = _SUFFIX.sub("", (name or "").lower())
    return re.sub(r"[^a-z0-9]+", " ", cleaned).strip()


def match_vendor(client_id: str, name: str | None) -> dict | None:
    target = _norm(name or "")
    if not target:
        return None
    vendors = store.find("vendors", client_id=client_id)
    for v in vendors:
        if _norm(v["name"]) == target:
            return v
    for v in vendors:
        n = _norm(v["name"])
        if n and (n in target or target in n) and min(len(n), len(target)) >= 6:
            return v
    return None


# ───────────────────────── deterministic extraction ─────────────────────────
def _num(text: str) -> float:
    return r2(float(text.replace(",", "").replace("$", "").strip()))


def _title(name: str) -> str:
    if name.isupper():
        small = {"and", "of", "the", "&"}
        words = [w.capitalize() if (i == 0 or w.lower() not in small) else w.lower() for i, w in enumerate(name.split())]
        return " ".join(words)
    return name


ITEM_RE = re.compile(r"^(?P<desc>.+?)\s+(?P<qty>[\d,]+(?:\.\d+)?)\s+\$?(?P<unit>[\d,]+\.\d{2})\s+\$?(?P<amount>[\d,]+\.\d{2})$")


def heuristic_extract(text: str, filename: str = "") -> dict:
    """Best-effort invoice extraction without a model. Returns the Extraction fields the bot submits."""
    lines = [ln.strip() for ln in (text or "").splitlines() if ln.strip()]
    snippets: dict[str, str] = {}
    conf: dict[str, float] = {}

    def grab(field: str, patterns: list[str], cast=str, flags=re.IGNORECASE):
        for i, pattern in enumerate(patterns):
            rx = re.compile(pattern, flags)
            for ln in lines:
                m = rx.search(ln)
                if m:
                    try:
                        value = cast(m.group(1).strip())
                    except Exception:
                        continue
                    snippets[field] = ln[:200]
                    conf[field] = 0.98 if i == 0 else 0.86
                    return value
        conf[field] = 0.3
        return None

    remit_vendor = None
    for ln in lines:
        m = re.search(r"Remit\s*To\s*:?\s*(.+?)\s*[-–]\s*Account", ln, re.IGNORECASE)
        if m:
            remit_vendor = m.group(1).strip()
            snippets["vendor_name"] = ln[:200]
            conf["vendor_name"] = 0.98
            break
    vendor = remit_vendor
    if not vendor:
        for ln in lines[:4]:
            if ln.upper() not in ("INVOICE", "RECEIPT", "STATEMENT") and not re.search(r"\d{3,}", ln):
                vendor = _title(ln)
                snippets["vendor_name"] = ln[:200]
                conf["vendor_name"] = 0.85
                break
    if not vendor:
        stem = Path(filename).stem if filename else ""
        vendor = _title(re.sub(r"[-_]+", " ", stem)).strip() or "Unknown vendor"
        conf["vendor_name"] = 0.25

    invoice_number = grab("invoice_number", [r"Invoice\s*(?:Number|No\.?|#)\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9-]*)",
                                              r"\bInv(?:oice)?\s*[:#]\s*([A-Za-z0-9][A-Za-z0-9-]*)"])
    invoice_date = grab("invoice_date", [r"Invoice\s*Date\s*:?\s*(\d{4}-\d{2}-\d{2})", r"\bDate\s*:?\s*(\d{4}-\d{2}-\d{2})"])
    due_date = grab("due_date", [r"Due\s*Date\s*:?\s*(\d{4}-\d{2}-\d{2})", r"\bDue\s*:?\s*(\d{4}-\d{2}-\d{2})"])
    terms = grab("payment_terms", [r"Terms\s*:?\s*(.+)$"])
    subtotal = grab("subtotal", [r"Subtotal\s*:?\s*\$?([\d,]+\.\d{2})"], _num)
    tax = grab("tax", [r"\bTax\s*:?\s*\$?([\d,]+\.\d{2})"], _num)
    total = grab("total", [r"Total\s*Due\s*:?\s*\$?([\d,]+\.\d{2})", r"Amount\s*Due\s*:?\s*\$?([\d,]+\.\d{2})",
                           r"\bTotal\s*:?\s*\$?([\d,]+\.\d{2})"], _num)
    remit = grab("remit_to_bank_last4", [r"Account\s*ending\s*(?:in\s*)?(\d{4})", r"Acct\.?\s*(?:ending|#)\s*:?\s*\*{0,}(\d{4})"])

    items: list[dict] = []
    for ln in lines:
        if re.match(r"^(description|item)\b", ln, re.IGNORECASE):
            continue
        m = ITEM_RE.match(ln)
        if m:
            try:
                items.append({"description": m.group("desc").strip(), "quantity": float(m.group("qty").replace(",", "")),
                              "unit_price": _num(m.group("unit")), "amount": _num(m.group("amount"))})
            except Exception:
                continue
    if total is None and items:
        total = r2(sum(i["amount"] for i in items))
        conf["total"] = 0.7
    today = str(settings.demo_today)
    found = sum(1 for f in ("vendor_name", "invoice_number", "invoice_date", "due_date", "total") if conf.get(f, 0) >= 0.8)
    confidence = round(min(0.98, 0.42 + 0.1 * found + (0.06 if items else 0)), 2)
    if not lines:
        confidence = 0.2
    first = items[0]["description"] if items else "no line items found"
    more = f" + {len(items) - 1} more" if len(items) > 1 else ""
    return {
        "vendor_name": vendor,
        "invoice_number": invoice_number or "UNKNOWN",
        "invoice_date": invoice_date or today,
        "due_date": due_date or add_days(invoice_date or today, 30),
        "subtotal": subtotal,
        "tax": tax,
        "total": total if total is not None else 0.0,
        "currency": "USD",
        "line_items": items,
        "payment_terms": terms,
        "remit_to_bank_last4": remit,
        "summary": f"{vendor} invoice {invoice_number or '(no number)'} for {money(total or 0)}: {first}{more}",
        "confidence": confidence,
        "field_confidence": {k: round(v, 2) for k, v in conf.items()},
        "source_snippets": snippets,
        "injection_detected": bool(scan_injection(text)),
    }


def snippet_for(text: str, value) -> str | None:
    """The line of source text containing a value (source link for an extracted field)."""
    if value in (None, ""):
        return None
    needles = [str(value)]
    if isinstance(value, (int, float)):
        needles = [f"{float(value):,.2f}", f"{float(value):.2f}"]
    for ln in (text or "").splitlines():
        if any(n and n.lower() in ln.lower() for n in needles):
            return ln.strip()[:200]
    return None
