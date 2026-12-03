"""Communications: the client <-> firm thread, meetings (.ics) and the mock outbox."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from .config import settings
from .events import log_event
from .store import store
from .util import now_iso, parse_date

SLOT_TIMES = [(10, 0), (11, 0), (14, 0), (15, 30)]
SLOT_MINUTES = 30


def _client_name(client_id: str | None) -> str:
    row = store.get("clients", client_id)
    return row["name"] if row else ""


def _controller(client_id: str) -> dict:
    client = store.get("clients", client_id) or {}
    return store.get("users", client.get("controller_id")) or {"name": "Your controller", "email": "", "title": "Controller"}


# ───────────────────────── messages ─────────────────────────
def message_out(row: dict) -> dict:
    return {
        "id": row["id"],
        "client_id": row["client_id"],
        "client_name": _client_name(row["client_id"]),
        "from_type": row.get("from_type") or "bot",
        "from_name": row.get("from_name") or "",
        "body": row.get("body") or "",
        "at": row.get("at"),
        "workflow_id": row.get("workflow_id"),
        "kind": row.get("kind") or "message",
    }


def post_message(client_id: str, from_type: str, from_name: str, body: str, kind: str = "message",
                 workflow_id: str | None = None) -> dict:
    """Append a message to the client thread. from_type: client | employee | bot (from_name = bot id for bots)."""
    row = store.insert("messages", {
        "client_id": client_id,
        "from_type": from_type,
        "from_name": from_name,
        "body": body.strip(),
        "at": now_iso(),
        "read_by_client": from_type == "client",
        "read_by_firm": from_type != "client",
        "workflow_id": workflow_id,
        "kind": kind,
    })
    return row


def thread(client_id: str) -> list[dict]:
    return sorted(store.find("messages", client_id=client_id), key=lambda m: (m.get("at") or "", m["id"]))


def mark_read(client_id: str, reader: str) -> None:
    field = "read_by_client" if reader == "client" else "read_by_firm"
    for m in store.find("messages", client_id=client_id):
        if not m.get(field):
            store.update("messages", m["id"], **{field: True})


def unread_count(client_id: str, reader: str) -> int:
    field = "read_by_client" if reader == "client" else "read_by_firm"
    return sum(1 for m in store.find("messages", client_id=client_id) if not m.get(field))


# ───────────────────────── meetings ─────────────────────────
def _local(dt: datetime) -> datetime:
    return dt.astimezone()


def _slot_label(start: datetime) -> str:
    hour = start.strftime("%I:%M %p").lstrip("0")
    return f"{start.strftime('%a %b')} {start.day} - {hour}"


def available_slots(client_id: str) -> list[dict]:
    """Open 30-minute slots with the client's controller over the next five business days."""
    taken = {m.get("start") for m in store.find("meetings", status="booked")}
    day = parse_date(str(settings.demo_today))
    slots: list[dict] = []
    days_added = 0
    while days_added < 5:
        day += timedelta(days=1)
        if day.weekday() >= 5:
            continue
        days_added += 1
        for hour, minute in SLOT_TIMES:
            start = _local(datetime(day.year, day.month, day.day, hour, minute))
            end = start + timedelta(minutes=SLOT_MINUTES)
            iso = start.isoformat(timespec="seconds")
            if iso in taken:
                continue
            slots.append({"start": iso, "end": end.isoformat(timespec="seconds"), "label": _slot_label(start)})
    return slots


def meeting_out(row: dict) -> dict:
    return {
        "id": row["id"],
        "client_id": row["client_id"],
        "client_name": _client_name(row["client_id"]),
        "title": row.get("title") or "Call",
        "start": row.get("start"),
        "end": row.get("end"),
        "with_name": row.get("with_name") or "",
        "status": row.get("status") or "booked",
        "topic": row.get("topic"),
        "ics_url": f"/api/meetings/{row['id']}/ics",
    }


def book_meeting(client_id: str, start: str, topic: str, booked_by: str) -> dict:
    """Book a slot with the client's controller. Raises ValueError if the slot is not open."""
    slot = next((s for s in available_slots(client_id) if s["start"] == start), None)
    if slot is None:
        try:  # tolerate equivalent timestamps in a different offset
            wanted = datetime.fromisoformat(start)
            slot = next((s for s in available_slots(client_id) if datetime.fromisoformat(s["start"]) == wanted), None)
        except Exception:
            slot = None
    if slot is None:
        raise ValueError("That time is no longer available - please pick another slot.")
    controller = _controller(client_id)
    topic = (topic or "").strip() or "Check-in"
    row = store.insert("meetings", {
        "client_id": client_id,
        "title": f"Call with {controller['name']}",  # the topic and the person each have their own field
        "start": slot["start"],
        "end": slot["end"],
        "with_name": controller["name"],
        "status": "booked",
        "topic": topic,
        "created_at": now_iso(),
    })
    by_client = booked_by != "client_relations"
    log_event(client_id=client_id, actor_type="client" if by_client else "bot", actor=booked_by,
              kind="message", title=f"Meeting booked with {controller['name']}: {topic}", detail=slot["label"],
              client_visible=True, client_title=f"You booked a call with {controller['name']}: {topic}" if by_client else None)
    return row


def cancel_meeting(meeting_id: str, cancelled_by: str) -> dict:
    row = store.get("meetings", meeting_id)
    if not row:
        raise KeyError(meeting_id)
    row = store.update("meetings", meeting_id, status="cancelled")
    log_event(client_id=row["client_id"], actor_type="client", actor=cancelled_by, kind="message",
              title=f"Meeting cancelled: {row['title']}", client_title=f"You cancelled a meeting: {row['title']}",
              client_visible=True)
    return row


def next_meeting(client_id: str) -> dict | None:
    upcoming = [m for m in store.find("meetings", client_id=client_id, status="booked")]
    upcoming.sort(key=lambda m: m.get("start") or "")
    return upcoming[0] if upcoming else None


def ics(meeting: dict) -> str:
    def stamp(value: str) -> str:
        return datetime.fromisoformat(value).astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    def esc(text: str) -> str:
        return (text or "").replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", "\\n")

    client = store.get("clients", meeting["client_id"]) or {}
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", f"PRODID:-//{settings.firm_name}//Client Portal//EN", "METHOD:PUBLISH",
        "BEGIN:VEVENT", f"UID:{meeting['id']}@arbor-ledger.demo",
        f"DTSTAMP:{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}",
        f"DTSTART:{stamp(meeting['start'])}", f"DTEND:{stamp(meeting['end'])}",
        f"SUMMARY:{esc(meeting.get('title') or 'Call')}",
        f"DESCRIPTION:{esc(str(settings.firm_name) + ' - ' + (client.get('name') or '') + ' - ' + (meeting.get('topic') or ''))}",
        "LOCATION:Video call", "END:VEVENT", "END:VCALENDAR",
    ]
    return "\r\n".join(lines) + "\r\n"
