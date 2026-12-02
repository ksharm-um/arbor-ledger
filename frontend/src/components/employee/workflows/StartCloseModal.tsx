"use client";

import { useEffect } from "react";
import { StartCloseModal as CloseDialog } from "@/components/employee/command/StartCloseModal";
import { employeeApi } from "@/lib/api";
import { useApi } from "@/lib/hooks";

/**
 * "Start month-end close" on the pages that have no portfolio rows of their own: Workflows (the client the list is
 * filtered to is picked when the dialog opens) and Client 360 (that client is picked). It is the Command Center's
 * dialog, so the same task has one design wherever it starts.
 *
 * The client list (with each client's close period and status) is read when the page loads and again each time the
 * dialog opens. Handing it over ready means the dialog opens with its client picker already there, so the picker
 * takes focus as the dialog opens instead of arriving after the dialog has settled focus on itself. Until the first
 * read succeeds, the dialog loads the list itself and shows its own loading and error states.
 */
export function StartCloseModal({
  open,
  onClose,
  defaultClientId,
}: {
  open: boolean;
  onClose: () => void;
  defaultClientId?: string | null;
}) {
  const clients = useApi(() => employeeApi.clients(), { topics: [], pollMs: 0 });
  const { refresh } = clients;

  // a close may have started (or finished) elsewhere since the page loaded
  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  return <CloseDialog open={open} onClose={onClose} portfolio={clients.data} defaultClientId={defaultClientId ?? null} />;
}
