"use client";

import { useState } from "react";
import { MessagesSquare, Send } from "lucide-react";
import { Button, Field, Modal, Textarea } from "@/components/ui";
import { useAssistant } from "@/components/providers/portal";
import { employeeApi } from "@/lib/api";
import { actorLabel } from "@/lib/bots";
import { useAction } from "@/lib/hooks";
import type { Client, Message } from "@/lib/types";

const MAX_BODY = 2000;

/** Quick "Message client" composer. The message lands in the shared thread (client Connect page + Messages tab). */
export function MessageClientModal({
  open,
  onClose,
  client,
  lastMessage,
  onSent,
  onOpenThread,
}: {
  open: boolean;
  onClose: () => void;
  client: Client;
  /** latest message in the thread, shown for context */
  lastMessage: Message | null;
  onSent: () => Promise<void> | void;
  onOpenThread: () => void;
}) {
  const { busy, run } = useAction();
  const assistant = useAssistant();
  // the draft lives here (not inside the Modal) so closing the dialog by accident does not lose it
  const [body, setBody] = useState("");
  const text = body.trim();
  const tooLong = text.length > MAX_BODY;

  const send = async () => {
    if (!text || tooLong) return;
    const sent = await run(() => employeeApi.sendMessage(client.id, text), {
      success: `Message sent to ${client.owner_name}`,
      error: "Message not sent",
    });
    if (sent) {
      setBody("");
      await onSent();
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!busy}
      size="md"
      title={`Message ${client.owner_name}`}
      description={`${client.name} · appears in their Connect page straight away`}
      footer={
        <>
          <Button
            variant="ghost"
            icon={<MessagesSquare />}
            disabled={busy}
            className="sm:mr-auto sm:-ml-2"
            onClick={() => {
              onClose();
              onOpenThread();
            }}
          >
            Open full thread
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button icon={<Send />} loading={busy} disabled={!text || tooLong} onClick={() => void send()}>
            Send message
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {lastMessage ? (
          <figure className="rounded-[var(--r-ctl)] border border-line bg-well px-3.5 py-3">
            <figcaption className="ui-label">Latest in the thread · {actorLabel(lastMessage.from_name)}</figcaption>
            <blockquote className="mt-1.5 line-clamp-3 whitespace-pre-line text-[0.8125rem] leading-5 text-ink-2">{lastMessage.body}</blockquote>
          </figure>
        ) : null}
        <Field
          label="Message"
          required
          error={tooLong ? `Keep it under ${MAX_BODY.toLocaleString("en-US")} characters.` : null}
          hint="Plain English works best. Ctrl or Cmd + Enter sends."
        >
          <Textarea
            rows={5}
            value={body}
            disabled={busy}
            data-autofocus=""
            placeholder={`Write to ${client.owner_name}`}
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                void send();
              }
            }}
          />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-3">
          <p className="text-xs leading-5 text-ink-3">Not sure how to put it? Grok Bot can write a first draft for you to edit.</p>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => {
              onClose();
              assistant.open(`Draft a short, friendly update for ${client.owner_name} at ${client.name} about `);
            }}
          >
            Ask Grok Bot to draft it
          </Button>
        </div>
      </div>
    </Modal>
  );
}
