"""Listing employee messages must leave read receipts alone until a thread is opened."""
import pytest

from app import comms
from app.config import settings
from app.store import store
from test_hardening import JORDAN, api, auth, fresh, quiet_testclient

pytestmark = quiet_testclient
MESSAGES = "/api/employee/messages"
COFFEE, HVAC = "CL-001", "CL-002"


@pytest.fixture
def inbox(fresh, api, monkeypatch):
    monkeypatch.setattr(settings, "_listen_port", None)
    times = (f"2026-11-30T10:{minute:02d}:00-05:00" for minute in range(60))
    monkeypatch.setattr(comms, "now_iso", lambda: next(times))

    # Keep the demo users and clients, but make the unread counts independent of seed history.
    for message in store.all("messages"):
        store.delete("messages", message["id"])
    comms.post_message(COFFEE, "employee", "Jordan", "Statement")
    comms.post_message(COFFEE, "client", "Maya", "Invoice")
    comms.post_message(COFFEE, "client", "Maya", "Receipt")
    comms.post_message(HVAC, "employee", "Jordan", "Quote request")
    comms.post_message(HVAC, "client", "Marcus", "Estimate")
    api.headers.update(auth(JORDAN))
    return api


def unread_counts(inbox):
    response = inbox.get(MESSAGES)
    assert response.status_code == 200
    counts = {thread["client"]["id"]: thread["unread"] for thread in response.json()}
    return counts[COFFEE], counts[HVAC]


def receipts():
    return {m["body"]: (m["read_by_firm"], m["read_by_client"]) for m in store.all("messages")}


UNOPENED = {  # (read by firm, read by client)
    "Statement": (True, False),
    "Invoice": (False, True),
    "Receipt": (False, True),
    "Quote request": (True, False),
    "Estimate": (False, True),
}


def test_refresh_preserves_unread_messages(inbox):
    for _ in range(2):
        assert unread_counts(inbox) == (2, 1)
        assert receipts() == UNOPENED


def test_open_and_reopen_only_mark_the_selected_thread_read_for_the_firm(inbox):
    opened = {**UNOPENED, "Invoice": (True, True), "Receipt": (True, True)}
    for _ in range(2):
        response = inbox.post(f"{MESSAGES}/{COFFEE}/read")
        assert response.status_code == 200
        result = response.json()
        assert result["client_id"] == COFFEE
        assert result["unread"] == 0
        assert receipts() == opened
        assert unread_counts(inbox) == (0, 1)


def test_new_client_message_is_unread_after_opening(inbox):
    assert inbox.post(f"{MESSAGES}/{HVAC}/read").status_code == 200
    assert unread_counts(inbox) == (2, 0)

    comms.post_message(HVAC, "client", "Marcus", "Correction")
    assert unread_counts(inbox) == (2, 1)
    assert receipts() == {**UNOPENED, "Estimate": (True, True), "Correction": (False, True)}


def test_unknown_thread_cannot_clear_unread_messages(inbox):
    assert inbox.post(f"{MESSAGES}/CL-999/read").status_code == 404
    assert receipts() == UNOPENED
    assert unread_counts(inbox) == (2, 1)
