"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/providers/portal";
import { employeeApi } from "@/lib/api";
import type { Approval, DecisionInput } from "@/lib/types";
import { nextStep, type NextStep } from "./helpers";

export interface DecisionController {
  /** true while any decision on this approval is in flight */
  busy: boolean;
  /** which button started it ("approve", "correct", "return", "reject") */
  busyKey: string | null;
  /**
   * Records the decision, toasts what happens next and refreshes the page data.
   * Rejects when the API refuses it (after toasting), so a ConfirmDialog stays open and shows the reason.
   */
  submit: (key: string, input: DecisionInput, subject?: string) => Promise<void>;
  /** Same as submit, for plain buttons: never rejects. Resolves to whether the decision was recorded. */
  submitQuiet: (key: string, input: DecisionInput, subject?: string) => Promise<boolean>;
}

/** One decision package = one controller. Buttons disable each other while a decision is in flight. */
export function useDecision(approval: Approval, onDecided: () => Promise<void> | void): DecisionController {
  const { toast } = useToast();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const mounted = useRef(false);
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const submit = useCallback(
    async (key: string, input: DecisionInput, subject?: string): Promise<void> => {
      if (inFlight.current) return;
      inFlight.current = true;
      setBusyKey(key);
      try {
        await employeeApi.decide(approval.id, input);
        const message: NextStep = nextStep(approval, input.decision, subject);
        toast({ title: message.title, description: message.description, tone: "success" });
        await onDecided();
      } catch (err) {
        const error = err instanceof Error ? err : new Error("The decision could not be recorded.");
        toast({ title: "Decision not recorded", description: error.message, tone: "error" });
        throw error;
      } finally {
        inFlight.current = false;
        if (mounted.current) setBusyKey(null);
      }
    },
    [approval, onDecided, toast],
  );

  const submitQuiet = useCallback(
    async (key: string, input: DecisionInput, subject?: string): Promise<boolean> => {
      try {
        await submit(key, input, subject);
        return true;
      } catch {
        return false;
      }
    },
    [submit],
  );

  return { busy: busyKey !== null, busyKey, submit, submitQuiet };
}
