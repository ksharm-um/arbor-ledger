"use client";

import { useMemo } from "react";
import { employeeApi } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { JournalEntry, WorkflowDetail } from "@/lib/types";
import { AP_ACCOUNT } from "./helpers";

/** "2026-11-21" or "2026-11-27T17:23:00-05:00" -> "2026-11" */
function periodOf(value: string | null | undefined): string | null {
  return value && /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : null;
}

/**
 * The bill's own journal entries when the workflow payload does not carry them. Bills paid before the bots tagged
 * their entries with a workflow id (the seeded history) keep the link on the bill only (`entry_id`,
 * `payment_entry_id`), so those two entries are read from the client ledger: both touch Accounts Payable, in the
 * month of the invoice and the month of the payment. Returns [] while loading, on error, or when nothing is missing.
 */
export function useBillEntries(data: WorkflowDetail | null | undefined): JournalEntry[] {
  const bill = data?.bill ?? null;
  const present = data?.journal_entries;

  const missing = useMemo(() => {
    if (!bill) return [];
    const have = new Set((present ?? []).map((entry) => entry.id));
    return [bill.entry_id, bill.payment_entry_id].filter((id): id is string => !!id && !have.has(id));
  }, [bill, present]);

  const periods = useMemo(() => {
    if (!bill) return [];
    const list = [periodOf(bill.invoice_date), periodOf(bill.paid_at)].filter((period): period is string => !!period);
    return [...new Set(list)];
  }, [bill]);

  const clientId = bill?.client_id ?? "";
  const ledger = useApi(
    async () => {
      const pages = await Promise.all(periods.map((period) => employeeApi.ledger(clientId, { period, account: AP_ACCOUNT })));
      return pages.flat();
    },
    { deps: [clientId, periods], enabled: clientId !== "" && missing.length > 0 && periods.length > 0, topics: [], pollMs: 0 },
  );

  return useMemo(() => (ledger.data ?? []).filter((entry) => missing.includes(entry.id)), [ledger.data, missing]);
}
