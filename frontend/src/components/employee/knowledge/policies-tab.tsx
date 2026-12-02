"use client";

import { useId, useState } from "react";
import { Lock, RotateCcw, Scale } from "lucide-react";
import { Button, Card, ConfirmDialog, EmptyState, IconButton, Input, Switch } from "@/components/ui";
import { GuardrailBadge } from "@/components/domain";
import { useAction } from "@/lib/hooks";
import { employeeApi } from "@/lib/api";
import { GUARDRAILS } from "@/lib/bots";
import { money, pct } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { GuardrailClass, Policy } from "@/lib/types";

const CLASS_ORDER: GuardrailClass[] = ["A", "B", "C", "D"];

/**
 * Policies the control plane refuses to switch off (backend `guardrails.PROTECTED`). The API does not say which they
 * are, so this list mirrors it. While such a policy is on it shows "Always on" instead of a switch: a switch the API
 * always refuses would look like it works and then fail. A protected policy that is somehow off keeps its switch, so
 * it can be turned back on.
 */
const PROTECTED = new Set(["POL-C1", "POL-D1", "POL-D2", "POL-D3"]);

function thresholdLabel(policy: Policy): string {
  if (policy.threshold === null) return "";
  return policy.unit === "usd"
    ? money(policy.threshold, { cents: !Number.isInteger(policy.threshold) })
    : policy.unit === "confidence"
      ? pct(policy.threshold, 0)
      : String(policy.threshold);
}

function validate(policy: Policy, raw: string): { value: number | null; error: string | null } {
  if (raw.trim() === "") return { value: null, error: "Enter a number" };
  const value = Number(raw);
  if (!Number.isFinite(value)) return { value: null, error: "Enter a number" };
  if (policy.unit === "confidence" && (value < 0 || value > 1)) return { value: null, error: "Must be between 0 and 1" };
  if (value < 0) return { value: null, error: "Cannot be negative" };
  return { value, error: null };
}

function PolicyRow({ policy, onChanged }: { policy: Policy; onChanged: () => Promise<void> | void }) {
  const save = useAction();
  const toggle = useAction();
  const inputId = useId();
  const hintId = useId();
  /** null = showing the saved threshold; a string = the user is editing */
  const [draft, setDraft] = useState<string | null>(null);
  /** the switch position while its request is in flight */
  const [pendingEnabled, setPendingEnabled] = useState<boolean | null>(null);
  /** switching a guardrail off waits for this confirmation */
  const [confirmingOff, setConfirmingOff] = useState(false);

  const hasThreshold = policy.threshold !== null;
  const shown = draft ?? (policy.threshold === null ? "" : String(policy.threshold));
  const parsed = draft === null ? { value: policy.threshold, error: null } : validate(policy, draft);
  const changed = draft !== null && parsed.value !== policy.threshold;
  const canSave = changed && parsed.error === null && parsed.value !== null && !save.busy;

  const saveThreshold = () => {
    if (!canSave || parsed.value === null) return;
    const next = parsed.value;
    void save.run(() => employeeApi.updatePolicy(policy.id, { threshold: next }), {
      success: `${policy.code} threshold saved`,
      error: `${policy.code} was not changed`,
      onSuccess: async () => {
        await onChanged();
        setDraft(null);
      },
    });
  };

  const setEnabled = async (enabled: boolean) => {
    setPendingEnabled(enabled);
    await toggle.run(() => employeeApi.updatePolicy(policy.id, { enabled }), {
      success: `${policy.code} ${enabled ? "enabled" : "disabled"}`,
      error: `${policy.code} was not changed`,
    });
    // refetch either way: on a refusal the switch goes back to what the control plane holds
    await onChanged();
    setPendingEnabled(null);
  };

  /** Switching a policy on is instant; switching one off is consequential, so it asks first. */
  const onSwitch = (next: boolean) => {
    if (next) void setEnabled(true);
    else setConfirmingOff(true);
  };

  const enabled = pendingEnabled ?? policy.enabled;
  const locked = PROTECTED.has(policy.code) && policy.enabled;
  const invalid = changed && parsed.error !== null;

  return (
    <li className="flex flex-col gap-4 px-4 py-4 sm:px-5 @4xl:flex-row @4xl:items-start @4xl:gap-10">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="font-mono text-xs tracking-[-0.01em] text-ink-3">{policy.code}</span>
          <span className={cn("text-sm font-medium leading-5", enabled ? "text-ink" : "text-ink-3")}>{policy.title}</span>
          {!enabled ? <span className="text-xs text-ink-3">Disabled</span> : null}
        </div>
        <p className="mt-1 max-w-2xl text-[0.8125rem] leading-5 text-ink-3">{policy.description}</p>
        {locked ? (
          <p className="mt-2 text-xs leading-5 text-ink-2">This policy protects client money and cannot be switched off.</p>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-wrap items-start gap-x-8 gap-y-3 @4xl:justify-end">
        {hasThreshold ? (
          <form
            className="flex flex-col gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              saveThreshold();
            }}
          >
            <div className="flex items-center gap-1.5">
              <label htmlFor={inputId} className="sr-only">
                {policy.code} threshold{policy.unit === "usd" ? " in US dollars" : policy.unit === "confidence" ? " (confidence, 0 to 1)" : ""}
              </label>
              <div className="relative w-36">
                {policy.unit === "usd" ? (
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-ink-3" aria-hidden="true">
                    $
                  </span>
                ) : null}
                <Input
                  id={inputId}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={policy.unit === "confidence" ? 1 : undefined}
                  step={policy.unit === "confidence" ? 0.01 : policy.unit === "usd" ? 50 : "any"}
                  value={shown}
                  disabled={save.busy}
                  aria-invalid={invalid ? true : undefined}
                  aria-describedby={hintId}
                  onChange={(event) => setDraft(event.target.value)}
                  className={cn("h-8 text-right tabular-nums sm:text-[0.8125rem]", policy.unit === "usd" && "pl-6", policy.unit === "confidence" && "pr-10")}
                />
                {policy.unit === "confidence" ? (
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[0.6875rem] font-medium text-ink-3" aria-hidden="true">
                    0-1
                  </span>
                ) : null}
              </div>
              <Button type="submit" size="sm" variant="secondary" loading={save.busy} disabled={!canSave}>
                Save
              </Button>
              {draft !== null && !save.busy ? (
                <IconButton label={`Reset to ${thresholdLabel(policy)}`} size="sm" icon={<RotateCcw />} onClick={() => setDraft(null)} />
              ) : null}
            </div>
            {invalid ? (
              <p id={hintId} role="alert" className="text-xs leading-4 text-danger-fg">
                {parsed.error}
              </p>
            ) : (
              <p id={hintId} className="text-xs leading-4 text-ink-3">
                {changed
                  ? `Saved value: ${thresholdLabel(policy)}`
                  : policy.unit === "usd"
                    ? "US dollars"
                    : policy.unit === "confidence"
                      ? "Confidence, 0 to 1"
                      : "Threshold"}
              </p>
            )}
          </form>
        ) : null}

        <div className="flex h-8 items-center">
          {locked ? (
            // a status, not a control: the lock takes the switch's place so "Always on" lines up with "Enabled"
            <span className="inline-flex w-[7.25rem] items-center gap-2.5 whitespace-nowrap text-sm font-medium leading-5 text-ink">
              <span className="flex w-9 shrink-0 justify-end" aria-hidden="true">
                <Lock className="size-4 text-ink-3" strokeWidth={1.75} />
              </span>
              Always on
            </span>
          ) : (
            <Switch
              checked={enabled}
              onChange={onSwitch}
              disabled={toggle.busy}
              label={enabled ? "Enabled" : "Disabled"}
              aria-label={`${policy.code} ${policy.title}: ${enabled ? "enabled" : "disabled"}`}
              // the padding makes the whole row of switch and label at least 28px tall to tap
              className="w-[7.25rem] py-1"
            />
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmingOff}
        onClose={() => setConfirmingOff(false)}
        tone="danger"
        title={`Switch off ${policy.code}?`}
        description={`“${policy.title}” stops being enforced from the next proposal. The change is written to the audit trail, and you can switch it back on at any time.`}
        confirmLabel={`Switch off ${policy.code}`}
        onConfirm={() => setEnabled(false)}
      />
    </li>
  );
}

/** Guardrail policies grouped by class A / B / C / D, with editable thresholds and an on / off switch. */
export function PoliciesTab({ policies, onChanged }: { policies: Policy[]; onChanged: () => Promise<void> | void }) {
  if (policies.length === 0) {
    return (
      <EmptyState
        icon={<Scale />}
        title="No policies are defined"
        description="Guardrail policies decide what bots may automate and what needs a person."
      />
    );
  }

  return (
    <div className="space-y-8">
      <p className="max-w-3xl text-[0.8125rem] leading-5 text-ink-3">
        Policies are enforced by backend code on every tool call, not by the bots. A change applies to the next proposal and is
        written to the audit trail.
      </p>
      {CLASS_ORDER.map((klass) => {
        const group = policies
          .filter((p) => p.klass === klass)
          .sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
        if (group.length === 0) return null;
        const info = GUARDRAILS[klass];
        const enabled = group.filter((p) => p.enabled).length;
        return (
          <section key={klass} aria-label={`Class ${klass} · ${info.label}`} className="@container min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pb-2.5">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <h3 className="shrink-0">
                  <GuardrailBadge klass={klass} className="text-sm font-semibold text-ink" />
                </h3>
                <p className="text-[0.8125rem] leading-5 text-ink-3">{info.description}</p>
              </div>
              <span className="text-xs tabular-nums text-ink-3">
                {enabled} of {group.length} enabled
              </span>
            </div>
            <Card padded={false}>
              <ul className="divide-y divide-line">
                {group.map((policy) => (
                  <PolicyRow key={policy.id} policy={policy} onChanged={onChanged} />
                ))}
              </ul>
            </Card>
          </section>
        );
      })}
    </div>
  );
}
