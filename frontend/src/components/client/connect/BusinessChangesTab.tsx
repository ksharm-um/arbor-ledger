"use client";

import { useState } from "react";
import { ClipboardList, Send } from "lucide-react";
import { Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { EmptyLine, Section } from "@/components/fx";
import { StatusChip } from "@/components/domain";
import { clientApi } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import { dateLong, timeAgo } from "@/lib/format";
import type { BusinessChange } from "@/lib/types";

const CHANGE_TYPES = [
  "New hire",
  "New location",
  "New loan or financing",
  "Major purchase",
  "Pricing change",
  "Ownership change",
  "Something else",
];

/** What the firm does with each kind of change, in the owner's words. */
const TYPE_HINTS: Record<string, string> = {
  "New hire": "Who, roughly how many hours and the pay rate, so payroll costs land in the right month.",
  "New location": "The address and opening date, so rent, utilities and sales are tracked separately.",
  "New loan or financing": "Lender, amount and monthly payment, so the loan and interest are booked correctly.",
  "Major purchase": "What you bought and roughly what it cost, so large equipment is spread over its useful life.",
  "Pricing change": "What is changing and when, so a swing in sales or margin is not flagged as a problem.",
  "Ownership change": "Who is joining or leaving and their share, so owner accounts stay accurate.",
  "Something else": "Anything that changes how money moves in or out of the business.",
};

const STAGES: { status: BusinessChange["status"]; text: string }[] = [
  { status: "received", text: "We have it and your controller has been told." },
  { status: "in_progress", text: "We are updating the books, rules or payroll setup." },
  { status: "done", text: "Reflected in your numbers from the effective date." },
];

export function BusinessChangesTab({
  changes,
  controllerName,
  onChanged,
}: {
  changes: BusinessChange[];
  controllerName: string;
  onChanged: () => Promise<void>;
}) {
  const { busy, run } = useAction();
  const [type, setType] = useState(CHANGE_TYPES[0]);
  const [details, setDetails] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [touched, setTouched] = useState(false);

  const missing = details.trim().length === 0;
  const history = [...changes].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));

  const submit = async () => {
    setTouched(true);
    if (missing) return;
    const created = await run(
      () =>
        clientApi.submitBusinessChange({
          type,
          details: details.trim(),
          ...(effectiveDate ? { effective_date: effectiveDate } : {}),
        }),
      { success: "Thanks - we have it", error: "Could not send that change" },
    );
    if (!created) return;
    setDetails("");
    setEffectiveDate("");
    setTouched(false);
    await onChanged();
  };

  return (
    <div className="space-y-12 sm:space-y-14">
      <div className="grid items-start gap-x-12 gap-y-8 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* pt lines this heading up with the form's title across the gutter */}
        <div className="min-w-0 @3xl:pt-[0.9375rem]">
          <h2 className="text-sm font-semibold leading-5 tracking-tight text-ink">
            Tell us when something changes so the books stay right
          </h2>
          <p className="mt-2 max-w-md text-[0.8125rem] leading-relaxed text-ink-3">
            A new hire, a loan or a big purchase changes how we record your money. Tell us early and {controllerName} adjusts
            the books before month-end, instead of asking you about a surprise afterwards.
          </p>

          <h3 className="ui-label mt-8">What happens next</h3>
          <ol className="mt-3 divide-y divide-line border-y border-line">
            {STAGES.map((stage, index) => (
              <li key={stage.status} className="flex gap-3 py-3">
                <span className="w-4 shrink-0 font-mono text-xs leading-5 tabular-nums text-ink-4" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <StatusChip kind="change" status={stage.status} />
                  <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">{stage.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <Card padded={false} className="min-w-0">
          <div className="border-b border-line px-4 py-3.5 sm:px-5">
            <h2 className="text-sm font-semibold leading-5 tracking-tight text-ink">Report a change</h2>
            <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">Takes a minute. No accounting terms needed.</p>
          </div>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="space-y-5 p-4 sm:p-5">
              <Field label="What changed?" hint={TYPE_HINTS[type]}>
                <Select value={type} onChange={(event) => setType(event.target.value)} disabled={busy}>
                  {CHANGE_TYPES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Details" required error={touched && missing ? "Add a sentence or two so we know what to do." : null}>
                <Textarea
                  rows={4}
                  value={details}
                  onChange={(event) => setDetails(event.target.value)}
                  onBlur={() => setTouched(true)}
                  disabled={busy}
                  maxLength={1000}
                  placeholder="Tell us in your own words"
                />
              </Field>
              <Field label="Effective date" hint="Optional. When it starts or started." className="@xl:max-w-[16rem]">
                <Input type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} disabled={busy} />
              </Field>
            </div>
            <div className="flex justify-end rounded-b-[var(--r-card)] border-t border-line bg-well/60 px-4 py-3 sm:px-5">
              <Button loading={busy} icon={<Send />} className="max-sm:w-full">
                Send to my accounting team
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <Section
        title="What you have told us"
        count={history.length}
        contentClassName={history.length === 0 ? "pt-1.5" : "pt-0"}
      >
        {history.length === 0 ? (
          <EmptyLine icon={<ClipboardList />}>
            Nothing reported yet. When something changes in the business, report it here and you can follow it to done.
          </EmptyLine>
        ) : (
          <ul className="divide-y divide-line border-b border-line">
            {history.map((change) => (
              <li key={change.id} className="grid gap-x-10 gap-y-2 py-4 @2xl:grid-cols-[minmax(0,1fr)_10rem]">
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-5 text-ink">{change.type}</p>
                  <p className="mt-1 max-w-3xl whitespace-pre-wrap break-words text-sm leading-6 text-ink-2">{change.details}</p>
                  <p className="mt-1.5 text-xs leading-5 text-ink-3">
                    {change.effective_date ? `Effective ${dateLong(change.effective_date)}` : "No effective date given"} · Reported
                    by {change.created_by}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 @2xl:flex-col @2xl:items-end">
                  <StatusChip kind="change" status={change.status} />
                  <span className="text-xs leading-5 tabular-nums text-ink-3" title={dateLong(change.created_at)}>
                    Sent {timeAgo(change.created_at)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
