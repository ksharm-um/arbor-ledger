"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Plus, Trash2 } from "lucide-react";
import { Button, Card, CardHeader, ConfirmDialog, Field, IconButton, LinkButton, Select, Textarea } from "@/components/ui";
import { EmptyLine, Section } from "@/components/fx";
import { ActorChip, RuleSummary, StatusChip } from "@/components/domain";
import { useToast } from "@/components/providers/portal";
import { employeeApi } from "@/lib/api";
import { dateLong, readableText, titleCase } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import type { MemoryNote, Rule } from "@/lib/types";

const KIND_HINT: Record<MemoryNote["kind"], string> = {
  preference: "How this client likes things done (tone, timing, channels).",
  policy: "A client-specific accounting or approval rule of thumb.",
  context: "Background the bots should keep in mind.",
};
const MAX_NOTE = 500;

export function MemoryTab({
  clientId,
  clientName,
  memory,
  rules,
  onChanged,
}: {
  clientId: string;
  clientName: string;
  memory: MemoryNote[];
  rules: Rule[];
  onChanged: () => Promise<void> | void;
}) {
  const { busy, run } = useAction();
  const { toast } = useToast();
  const [kind, setKind] = useState<MemoryNote["kind"]>("preference");
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const [target, setTarget] = useState<MemoryNote | null>(null);

  const text = note.trim();
  const invalid = text.length < 3 ? "Write a short note the bots can act on." : text.length > MAX_NOTE ? `Keep it under ${MAX_NOTE} characters.` : null;
  const notes = [...memory].sort((a, b) => b.created_at.localeCompare(a.created_at));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (invalid) return;
    const saved = await run(() => employeeApi.addMemory(clientId, text, kind), {
      success: "Saved to client memory",
      error: "Could not save the note",
    });
    if (saved) {
      setNote("");
      setTouched(false);
      await onChanged();
    }
  };

  return (
    <div className="grid items-start gap-x-10 gap-y-8 @5xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 space-y-8">
        <Section
          title="What the bots know about this client"
          count={notes.length}
          description={
            <>
              Every bot reads these notes (through <span className="font-mono text-xs text-ink-2">get_client_context</span>) before it works on{" "}
              {clientName}.
            </>
          }
          contentClassName={notes.length === 0 ? "pt-1.5" : "pt-0"}
        >
          {notes.length === 0 ? (
            <EmptyLine>No memory notes yet. Add a preference, a policy or some context and the bots will use it from the next task on.</EmptyLine>
          ) : (
            <ul className="divide-y divide-line">
              {notes.map((item) => (
                <li key={item.id} className="flex items-start gap-3 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-ink-3">
                      <span className="font-medium text-ink-2">{titleCase(item.kind)}</span>
                      <span aria-hidden="true" className="text-ink-4">
                        ·
                      </span>
                      <ActorChip actor={item.created_by} />
                      <span aria-hidden="true" className="text-ink-4">
                        ·
                      </span>
                      <span className="tabular-nums">{dateLong(item.created_at)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">{item.note}</p>
                  </div>
                  <IconButton
                    size="sm"
                    label="Delete this note"
                    icon={<Trash2 />}
                    disabled={busy}
                    onClick={() => setTarget(item)}
                    className="-mr-1.5 shrink-0 hover:text-danger-fg"
                  />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Rules that apply to this client"
          count={rules.length}
          description="Learned from human decisions, tested, then approved before the bots may use them."
          action={
            <LinkButton size="sm" variant="ghost" className="-mx-2.5" href="/employee/knowledge" iconRight={<ArrowRight />}>
              Knowledge & Learning
            </LinkButton>
          }
          contentClassName={rules.length === 0 ? "pt-1.5" : "pt-0"}
        >
          {rules.length === 0 ? (
            <EmptyLine
              action={
                <LinkButton size="sm" variant="secondary" href="/employee/knowledge">
                  Open Knowledge & Learning
                </LinkButton>
              }
            >
              No rules yet. When you correct a bot, the Learning Bot proposes a scoped rule here for your approval.
            </EmptyLine>
          ) : (
            <ul className="divide-y divide-line">
              {rules.map((rule) => (
                <li key={rule.id} className="py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <p className="min-w-0 text-sm font-medium leading-5 text-ink">
                      <span className="mr-2 font-mono text-xs font-normal text-ink-3">{rule.id}</span>
                      {readableText(rule.title)}
                    </p>
                    <StatusChip kind="rule" status={rule.status} />
                  </div>
                  <RuleSummary rule={rule} className="mt-1.5" />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Card className="@5xl:sticky @5xl:top-0">
        <CardHeader title="Teach the bots something" subtitle="Notes take effect on the next task. They never override firm policy or a guardrail." />
        <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
          <Field label="Kind" hint={KIND_HINT[kind]}>
            <Select value={kind} onChange={(event) => setKind(event.target.value as MemoryNote["kind"])} disabled={busy}>
              <option value="preference">Preference</option>
              <option value="policy">Policy</option>
              <option value="context">Context</option>
            </Select>
          </Field>
          <Field label="Note" required error={touched ? invalid : null} hint={`${text.length}/${MAX_NOTE} characters`}>
            <Textarea
              rows={4}
              value={note}
              maxLength={MAX_NOTE + 50}
              disabled={busy}
              placeholder="Write it the way you would brief a new team member."
              onChange={(event) => setNote(event.target.value)}
              onBlur={() => setTouched(note.length > 0)}
            />
          </Field>
          <Button type="submit" icon={<Plus />} loading={busy} disabled={text.length === 0} block>
            Add to memory
          </Button>
        </form>
      </Card>

      <ConfirmDialog
        open={!!target}
        onClose={() => setTarget(null)}
        tone="danger"
        title="Delete this memory note?"
        description={target ? `The bots will stop using it straight away: "${target.note.length > 140 ? `${target.note.slice(0, 140)}…` : target.note}"` : undefined}
        confirmLabel="Delete note"
        onConfirm={async () => {
          if (!target) return;
          const id = target.id;
          try {
            await employeeApi.deleteMemory(clientId, id);
          } catch (err) {
            const message = err instanceof Error && err.message ? err.message : "Please try again.";
            toast({ title: "Could not delete the note", description: message, tone: "error" });
            // rethrow: the dialog stays open and shows the message
            throw err;
          }
          toast({ title: "Note deleted from client memory", tone: "success" });
          await onChanged();
        }}
      />
    </div>
  );
}
