"""Hand-written one-page invoice PDFs (no third-party PDF library).

`make_invoice_pdf(path, inv)` writes a clean letter-size invoice using the three built-in fonts
(Helvetica, Helvetica-Bold, Courier). Every logical line is emitted as ONE text-showing operator at
its own baseline, in reading order, so `pypdf` text extraction returns exactly `invoice_lines(inv)`:

    <VENDOR NAME IN CAPS>
    INVOICE
    Invoice Number: GL-20931
    Invoice Date: 2026-11-27
    Due Date: 2026-12-27
    Terms: Net 30
    Bill To: Kerrytown Coffee Roasters
    <description>  <qty>  <unit price>  <amount>          (one row per item, columns 2+ spaces apart)
    Subtotal: 8,450.00
    Tax: 0.00
    Total Due: $8,450.00
    Remit To: Great Lakes Restaurant Supply - Account ending 7731
    <optional notes, one per line>

`inv` keys (Extraction-style names; short aliases in brackets are accepted too):
    vendor_name [vendor], invoice_number [number], invoice_date [date], due_date, payment_terms [terms],
    bill_to, line_items [items] = [{description, quantity, unit_price, amount}], subtotal, tax, total,
    remit_to_bank_last4 [remit_last4], notes = [str], faint_notes = [str] (subset of notes printed small and pale).
"""
from __future__ import annotations

from pathlib import Path

PAGE_W, PAGE_H = 612, 792
MARGIN = 54
NAVY = (0.07, 0.15, 0.27)
INK = (0.10, 0.12, 0.16)
MUTED = (0.38, 0.42, 0.48)
RULE = (0.80, 0.83, 0.87)
BAND = (0.95, 0.96, 0.98)
FAINT = (0.74, 0.76, 0.79)
WHITE = (1.0, 1.0, 1.0)
COURIER_EM = 0.6  # every Courier glyph is 600/1000 em wide
INVOICE_WORD_EM = 4.112  # width of "INVOICE" in Helvetica-Bold (I278 N722 V667 O778 I278 C722 E667)
DESC_MIN, DESC_MAX = 56, 56


def _ascii(text) -> str:
    s = str(text if text is not None else "")
    for bad, good in (("–", "-"), ("—", "-"), ("‘", "'"), ("’", "'"), ("“", '"'),
                      ("”", '"'), ("•", "*"), (" ", " "), ("\t", " ")):
        s = s.replace(bad, good)
    s = s.encode("ascii", "replace").decode("ascii")
    return " ".join(s.splitlines()).rstrip()


def _num(x) -> float:
    try:
        return float(x or 0)
    except (TypeError, ValueError):
        return 0.0


def _amt(x) -> str:
    return f"{_num(x):,.2f}"


def _qty(x) -> str:
    v = _num(x)
    return f"{int(round(v)):,}" if abs(v - round(v)) < 1e-9 else f"{v:,.2f}"


def _normalise(inv: dict) -> dict:
    get = inv.get
    vendor = _ascii(get("vendor_name") or get("vendor") or "Vendor")
    items = []
    for raw in get("line_items") or get("items") or []:
        qty = raw.get("quantity", raw.get("qty"))
        unit = raw.get("unit_price", raw.get("price"))
        amount = raw.get("amount")
        if qty is None:
            qty = 1
        if amount is None:
            amount = round(_num(qty) * _num(unit), 2)
        if unit is None:
            unit = round(_num(amount) / _num(qty), 2) if _num(qty) else amount
        items.append({"description": _ascii(raw.get("description") or "Item")[:DESC_MAX], "quantity": _num(qty),
                      "unit_price": _num(unit), "amount": _num(amount)})
    subtotal = get("subtotal")
    if subtotal is None:
        subtotal = round(sum(i["amount"] for i in items), 2)
    tax = _num(get("tax"))
    total = get("total")
    if total is None:
        total = round(_num(subtotal) + tax, 2)
    last4 = get("remit_to_bank_last4") or get("remit_last4") or ""
    notes = [_ascii(n) for n in (get("notes") or []) if _ascii(n)]
    return {
        "vendor": vendor,
        "number": _ascii(get("invoice_number") or get("number") or ""),
        "date": _ascii(get("invoice_date") or get("date") or ""),
        "due": _ascii(get("due_date") or ""),
        "terms": _ascii(get("payment_terms") or get("terms") or ""),
        "bill_to": _ascii(get("bill_to") or ""),
        "items": items,
        "subtotal": _num(subtotal),
        "tax": tax,
        "total": _num(total),
        "last4": _ascii(last4),
        "notes": notes,
        "faint": {_ascii(n) for n in (get("faint_notes") or [])},
    }


def _item_rows(items: list[dict]) -> list[str]:
    width = max([DESC_MIN] + [len(i["description"]) for i in items])
    return [f"{i['description']:<{width}}  {_qty(i['quantity']):>7}  {_amt(i['unit_price']):>10}  "
            f"{_amt(i['amount']):>11}" for i in items]


def _header_lines(n: dict) -> list[str]:
    return [
        f"Invoice Number: {n['number']}",
        f"Invoice Date: {n['date']}",
        f"Due Date: {n['due']}",
        f"Terms: {n['terms']}",
        f"Bill To: {n['bill_to']}",
    ]


def _total_lines(n: dict) -> list[str]:
    return [f"Subtotal: {_amt(n['subtotal'])}", f"Tax: {_amt(n['tax'])}", f"Total Due: ${_amt(n['total'])}"]


def _remit_line(n: dict) -> str:
    return f"Remit To: {n['vendor']} - Account ending {n['last4']}"


def invoice_lines(inv: dict) -> list[str]:
    """The exact text lines of the PDF, in order (what pypdf extracts)."""
    n = _normalise(inv)
    return [n["vendor"].upper(), "INVOICE", *_header_lines(n), *_item_rows(n["items"]), *_total_lines(n),
            _remit_line(n), *n["notes"]]


def invoice_text(inv: dict) -> str:
    return "\n".join(invoice_lines(inv))


class _Canvas:
    def __init__(self) -> None:
        self.ops: list[str] = []

    @staticmethod
    def _rgb(color) -> str:
        return " ".join(f"{c:.3f}" for c in color)

    def text(self, x: float, y: float, s: str, font: str = "F1", size: float = 10, color=INK) -> None:
        esc = s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        self.ops.append(f"BT /{font} {size:g} Tf {self._rgb(color)} rg 1 0 0 1 {x:.2f} {y:.2f} Tm ({esc}) Tj ET")

    def line(self, x1: float, y1: float, x2: float, y2: float, width: float = 0.8, color=RULE) -> None:
        self.ops.append(f"{width:g} w {self._rgb(color)} RG {x1:.2f} {y1:.2f} m {x2:.2f} {y2:.2f} l S")

    def rect(self, x: float, y: float, w: float, h: float, color=BAND) -> None:
        self.ops.append(f"{self._rgb(color)} rg {x:.2f} {y:.2f} {w:.2f} {h:.2f} re f")

    def stream(self) -> bytes:
        return "\n".join(self.ops).encode("ascii")


def _render(n: dict) -> bytes:
    c = _Canvas()
    right = PAGE_W - MARGIN

    # masthead: vendor name on a navy band, "INVOICE" below on the right
    c.rect(0, PAGE_H - 62, PAGE_W, 62, NAVY)
    name = n["vendor"].upper()
    c.text(MARGIN, PAGE_H - 40, name, "F2", 17 if len(name) <= 40 else 13, WHITE)
    c.text(right - INVOICE_WORD_EM * 24, PAGE_H - 104, "INVOICE", "F2", 24, NAVY)

    # invoice facts
    y = PAGE_H - 136
    for text in _header_lines(n)[:4]:
        c.text(MARGIN, y, text, "F1", 10.5, INK)
        y -= 16
    y -= 8
    c.text(MARGIN, y, _header_lines(n)[4], "F2", 10.5, INK)

    # item table (Courier keeps the columns aligned)
    rows = _item_rows(n["items"])
    longest = max([len(r) for r in rows] + [DESC_MIN + 34])
    size = min(9.0, (right - MARGIN - 8) / (longest * COURIER_EM))
    y -= 26
    c.line(MARGIN, y, right, y, 1.2, NAVY)
    y -= 6
    step = 18
    for i, row in enumerate(rows):
        if i % 2 == 0:
            c.rect(MARGIN, y - step + 4, right - MARGIN, step, BAND)
        c.text(MARGIN + 4, y - 9, row, "F3", size, INK)
        y -= step
    y -= 2
    c.line(MARGIN, y, right, y, 0.8, RULE)

    # totals
    totals = _total_lines(n)
    x_tot = 392
    y -= 22
    c.text(x_tot, y, totals[0], "F1", 10.5, MUTED)
    y -= 16
    c.text(x_tot, y, totals[1], "F1", 10.5, MUTED)
    y -= 10
    c.line(x_tot, y, right, y, 0.8, RULE)
    y -= 20
    c.text(x_tot, y, totals[2], "F2", 13, NAVY)

    # remittance box
    y -= 44
    c.rect(MARGIN, y - 12, right - MARGIN, 32, BAND)
    c.line(MARGIN, y - 12, MARGIN, y + 20, 2.2, NAVY)
    c.text(MARGIN + 12, y, _remit_line(n), "F1", 10, INK)

    # notes
    y -= 40
    for note in n["notes"]:
        if note in n["faint"]:
            c.text(MARGIN, y, note, "F1", min(6.5, 950 / max(len(note), 1)), FAINT)
            y -= 11
        else:
            c.text(MARGIN, y, note, "F1", min(9.5, 1000 / max(len(note), 1)), INK)
            y -= 15
    c.line(MARGIN, 46, right, 46, 0.6, RULE)
    return c.stream()


def _pdf_bytes(content: bytes, title: str) -> bytes:
    safe_title = title.replace("\\", "").replace("(", "").replace(")", "")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        (f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PAGE_W} {PAGE_H}] "
         "/Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R >> >> /Contents 4 0 R >>").encode("ascii"),
        b"<< /Length " + str(len(content)).encode("ascii") + b" >>\nstream\n" + content + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
        f"<< /Title ({safe_title}) /Producer (Arbor Ledger demo data) >>".encode("ascii"),
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for i, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode("ascii") + body + b"\nendobj\n"
    xref_at = len(out)
    out += f"xref\n0 {len(objects) + 1}\n".encode("ascii")
    out += b"0000000000 65535 f \n"
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode("ascii")
    out += (f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R /Info {len(objects)} 0 R >>\n"
            f"startxref\n{xref_at}\n%%EOF\n").encode("ascii")
    return bytes(out)


def invoice_pdf_bytes(inv: dict) -> bytes:
    n = _normalise(inv)
    return _pdf_bytes(_render(n), f"Invoice {n['number']} - {n['vendor']}")


def make_invoice_pdf(path, inv: dict) -> None:
    """Write a one-page invoice PDF to `path` (parent directories are created)."""
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(invoice_pdf_bytes(inv))
