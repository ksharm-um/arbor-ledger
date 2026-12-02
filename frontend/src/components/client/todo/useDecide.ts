"use client";

import { useCallback } from "react";
import { clientApi } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import type { DecisionInput, TodoItem } from "@/lib/types";

/**
 * Sends the client's decision on a to-do.
 *
 * `decide` toasts the outcome, hands the updated item to `onDecided`, and rejects when the request fails so a
 * ConfirmDialog awaiting it stays open and shows the reason. Callers outside a dialog can ignore the rejection
 * (the error toast has already been shown).
 */
export function useDecide(approvalId: string, onDecided: (updated: TodoItem) => void) {
  const { busy, run } = useAction();

  const decide = useCallback(
    async (input: DecisionInput, success: string): Promise<void> => {
      let reason = "";
      const result = await run(() => clientApi.decideTodo(approvalId, input), {
        success,
        onSuccess: onDecided,
        onError: (error) => {
          reason = error.message;
        },
      });
      if (result === undefined) throw new Error(reason || "That did not go through. Please try again.");
    },
    [approvalId, onDecided, run],
  );

  return { busy, decide };
}
