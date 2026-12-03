"use client";

import { useState, type ReactNode } from "react";
import { Mail, MessageSquare, Phone, PhoneCall } from "lucide-react";
import { Button, Card, Field, Input } from "@/components/ui";
import { Section } from "@/components/fx";
import { BotAvatar } from "@/components/domain";
import { clientApi } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import { initials } from "@/lib/format";
import type { Client, User } from "@/lib/types";
import { firstName, type ConnectTabId } from "./tabs";

const GROK_HANDLES = [
  { title: "Routine questions", text: "Balances, what is due, where a bill stands - answered in seconds, any time." },
  { title: "Document requests", text: "Asks for the receipt or statement we are missing and files it when it arrives." },
  { title: "Status updates", text: "Tells you when a bill is paid, a month is closed or something is waiting on you." },
  { title: "Reminders", text: "Nudges you before a payment, a call or a deadline so nothing slips." },
];

const PERSON_HANDLES = [
  { title: "Advice", text: "What the numbers mean for hiring, pricing, cash and big decisions." },
  { title: "Approvals", text: "Unusual entries and every month-end sign-off are reviewed by a person." },
  { title: "Bad news", text: "If something looks wrong, you hear it from a person, with a plan." },
  { title: "Anything sensitive", text: "Pay disputes, suspected fraud, changes to bank details." },
  { title: "Your tax preparer and lenders", text: "We work with them directly so you do not have to relay numbers." },
];

/** A ruled contact line; the whole row is the link, so its name reads "Email jordan@…". */
function ContactRow({ icon, label, href, value }: { icon: ReactNode; label: string; href: string; value: string }) {
  return (
    <a
      href={href}
      title={value}
      className="group flex min-w-0 items-center gap-3 px-4 py-3 outline-offset-[-2px] transition-colors hover:bg-hover sm:px-5"
    >
      <span className="flex shrink-0 text-ink-3 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:stroke-[1.75]" aria-hidden="true">
        {icon}
      </span>
      {/* on a phone the icon carries the label and the address gets the room; the word stays in the link's name */}
      <span className="sr-only shrink-0 text-[0.8125rem] leading-5 text-ink-3 @md:not-sr-only @md:w-14">{label}</span>
      <span className="min-w-0 truncate text-sm leading-5 tabular-nums text-ink underline decoration-line-2 underline-offset-[3px] transition-colors group-hover:decoration-ink-3">
        {value}
      </span>
    </a>
  );
}

function HandlesList({ items }: { items: { title: string; text: string }[] }) {
  return (
    <ul className="mt-4 divide-y divide-line border-y border-line">
      {items.map((item) => (
        <li key={item.title} className="py-3">
          <p className="text-sm font-medium leading-5 text-ink">{item.title}</p>
          <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">{item.text}</p>
        </li>
      ))}
    </ul>
  );
}

export function TeamTab({
  controller,
  client,
  onNavigate,
  onMessagesChanged,
}: {
  controller: User;
  client: Client;
  onNavigate: (tab: ConnectTabId) => void;
  /** a call-back request also lands in the message thread */
  onMessagesChanged: () => Promise<void>;
}) {
  const { busy, run } = useAction();
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);

  const first = firstName(controller.name);
  const email = controller.email || client.controller_email;
  const phone = controller.phone || client.controller_phone;
  const title = controller.title || client.controller_title;
  const missing = reason.trim().length === 0;

  const requestCallback = async () => {
    setTouched(true);
    if (missing) return;
    const sent = await run(() => clientApi.requestCallback(reason.trim()), {
      success: `${first} will call you back`,
      error: "Could not send the request",
    });
    if (!sent) return;
    setReason("");
    setTouched(false);
    await onMessagesChanged();
  };

  return (
    <div className="space-y-12 sm:space-y-14">
      <div className="grid gap-6 @3xl:grid-cols-2">
        <Card padded={false} className="flex min-w-0 flex-col">
          <div className="flex items-center gap-4 px-4 py-4 sm:px-5 sm:py-5">
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line-2 bg-surface text-[0.9375rem] font-medium tracking-[0.01em] text-ink-2"
              aria-hidden="true"
            >
              {controller.initials || initials(controller.name)}
            </span>
            <div className="min-w-0">
              <p className="ui-label">Your controller</p>
              <h2 className="mt-0.5 truncate text-base font-semibold leading-6 tracking-tight text-ink">{controller.name}</h2>
              <p className="text-[0.8125rem] leading-5 text-ink-3">
                {title} · Your named person for {client.name}
              </p>
            </div>
          </div>

          {email || phone ? (
            <div className="divide-y divide-line border-t border-line">
              {email ? <ContactRow icon={<Mail />} label="Email" href={`mailto:${email}`} value={email} /> : null}
              {phone ? <ContactRow icon={<Phone />} label="Phone" href={`tel:${phone.replace(/[^\d+]/g, "")}`} value={phone} /> : null}
            </div>
          ) : null}

          {/* Booking a call is the page header's action, so the card keeps the one thing only it offers. */}
          <div className="mt-auto flex flex-wrap gap-2 border-t border-line px-4 py-3.5 sm:px-5">
            <Button icon={<MessageSquare />} onClick={() => onNavigate("messages")}>
              Message {first}
            </Button>
          </div>
        </Card>

        <Card padded={false} className="flex min-w-0 flex-col">
          <div className="border-b border-line px-4 py-3.5 sm:px-5">
            <h2 className="text-sm font-semibold leading-5 tracking-tight text-ink">Request a call back</h2>
            <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-3">
              Rather talk it through? {first} will ring you{client.phone ? ` on ${client.phone}` : ""}.
            </p>
          </div>
          <form
            className="flex flex-1 flex-col"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void requestCallback();
            }}
          >
            <div className="p-4 sm:p-5">
              <Field
                label="What would you like to talk about?"
                required
                error={touched && missing ? "Add a few words so the call starts in the right place." : null}
                hint="The request is also added to your message thread."
              >
                <Input
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  disabled={busy}
                  maxLength={200}
                  placeholder="A few words about the reason"
                />
              </Field>
            </div>
            <div className="mt-auto flex border-t border-line px-4 py-3.5 sm:px-5">
              <Button variant="secondary" loading={busy} icon={<PhoneCall />}>
                Request a call back
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <Section title="Who does what" description="Grok Bot keeps things moving. A person makes every judgment call.">
        <div className="grid gap-x-12 gap-y-10 @3xl:grid-cols-2">
          <section aria-labelledby="grok-handles" className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center">
                <BotAvatar bot="client_relations" size="md" />
              </span>
              <div className="min-w-0">
                <h3 id="grok-handles" className="text-sm font-semibold leading-5 tracking-tight text-ink">
                  What Grok Bot handles
                </h3>
                <p className="text-xs leading-4 text-ink-3">Right away, around the clock</p>
              </div>
            </div>
            <HandlesList items={GROK_HANDLES} />
          </section>

          <section aria-labelledby="person-handles" className="min-w-0">
            <div className="flex items-center gap-3">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-2 bg-surface text-xs font-medium text-ink-2"
                aria-hidden="true"
              >
                {controller.initials || initials(controller.name)}
              </span>
              <div className="min-w-0">
                <h3 id="person-handles" className="text-sm font-semibold leading-5 tracking-tight text-ink">
                  What a person handles
                </h3>
                <p className="truncate text-xs leading-4 text-ink-3">
                  {controller.name}, {title}
                </p>
              </div>
            </div>
            <HandlesList items={PERSON_HANDLES} />
          </section>
        </div>
      </Section>
    </div>
  );
}
