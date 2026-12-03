"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Mail, PenLine } from "lucide-react";
import { HealthChip, MessageThread as MessageThreadView } from "@/components/domain";
import { useAssistant } from "@/components/providers/portal";
import { Button, IconButton, LinkButton } from "@/components/ui";
import type { MessageThread } from "@/lib/types";
import { NOT_PHONE, useMediaQuery } from "./use-media-query";

/**
 * The two header actions keep their words while the pane is wide (container 42rem and up) and become square icon
 * buttons below it. The words stay in the button for screen readers, so the accessible names never change.
 */
const ACTION = "@max-2xl:w-[1.875rem] @max-2xl:px-0";
const ACTION_LABEL = "sr-only @2xl:not-sr-only";

/**
 * The open conversation: who the client is and a way to their 360 on top, the transcript and composer below,
 * and one quiet line saying who else reads it. The pane is its own size container, so the header stays two lines
 * whether the list sits beside it (desktop) or not (phones).
 */
export function ThreadPane({
  thread,
  sending,
  onSend,
  onBack,
}: {
  thread: MessageThread;
  sending: boolean;
  onSend: (body: string) => Promise<void>;
  /** phones only: back to the list of threads */
  onBack: () => void;
}) {
  const assistant = useAssistant();
  const notPhone = useMediaQuery(NOT_PHONE);
  const { client } = thread;
  const clientHref = `/employee/clients/${encodeURIComponent(client.id)}`;
  const ownerFirstName = client.owner_name.replace(/^Dr\.?\s+/i, "").split(" ")[0] || client.owner_name;

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-line py-2.5 pl-4 pr-3 sm:pl-5 sm:pr-4">
        <IconButton label="Back to all threads" icon={<ArrowLeft />} onClick={onBack} className="-ml-2 lg:hidden" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-x-3">
            <Link
              href={clientHref}
              // padding plus the same negative margin: a 28px hit area without moving the text
              className="-my-0.5 min-w-0 truncate rounded-[4px] py-0.5 text-[0.9375rem] font-semibold leading-6 tracking-tight text-ink underline-offset-4 hover:underline"
            >
              {client.name}
            </Link>
            {/* beside the name when the pane has room; on a phone it opens the line below, so the name keeps the width */}
            <span className="hidden shrink-0 @sm:inline-flex">
              <HealthChip health={client.health} />
            </span>
          </div>
          {/*
            One line whatever the width: it ends in an ellipsis rather than pushing the transcript down. On a phone the
            line is 28px tall, so the email link's padded box (a 28px touch target) fits inside it and is not clipped.
          */}
          <p className="truncate text-xs leading-5 text-ink-3 max-sm:leading-7">
            <span className="@sm:hidden">
              <HealthChip health={client.health} />
              <span aria-hidden="true"> · </span>
            </span>
            Owner <span className="text-ink-2">{client.owner_name}</span>
            <span aria-hidden="true"> · </span>
            {client.industry}
            {client.owner_email ? (
              <>
                <span aria-hidden="true"> · </span>
                <a
                  href={`mailto:${client.owner_email}`}
                  className="rounded-[4px] py-1.5 text-ink-2 underline decoration-line-2 underline-offset-[3px] transition-colors hover:text-ink hover:decoration-ink-3"
                >
                  <Mail className="mr-1 inline-block h-3.5 w-3.5 align-[-0.1875rem]" strokeWidth={1.75} aria-hidden="true" />
                  {client.owner_email}
                </a>
              </>
            ) : null}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            icon={<PenLine />}
            title="Draft a reply with Grok Bot"
            className={ACTION}
            onClick={() => assistant.open(`Draft a reply to ${client.owner_name} at ${client.name} about `)}
          >
            <span className={ACTION_LABEL}>Draft with Grok Bot</span>
          </Button>
          <LinkButton href={clientHref} size="sm" variant="secondary" iconRight={<ArrowUpRight />} title="Open client" className={ACTION}>
            <span className={ACTION_LABEL}>Open client</span>
          </LinkButton>
        </div>
      </header>

      <MessageThreadView
        key={client.id}
        className="min-h-0 flex-1 px-4 pb-4 sm:px-5"
        viewer="employee"
        messages={thread.messages}
        sending={sending}
        onSend={onSend}
        // a phone has room for the name only; the header above already says which client this is
        placeholder={notPhone ? `Message ${ownerFirstName} at ${client.name}` : `Message ${ownerFirstName}`}
      />
      <p className="shrink-0 border-t border-line px-4 py-2 text-xs leading-5 text-ink-3 sm:px-5">
        <span className="@2xl:hidden">{client.owner_name} sees this thread in the client portal.</span>
        <span className="hidden @2xl:inline">
          {client.owner_name} sees this thread on the Connect page of the client portal, together with updates the bots post.
        </span>
      </p>
    </div>
  );
}
