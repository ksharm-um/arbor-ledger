"use client";

import { Card } from "@/components/ui";
import { Section } from "@/components/fx";
import { MessageThread } from "@/components/domain";
import type { Message } from "@/lib/types";

/** The shared thread with the owner. Sending lives in the page so a send in flight survives a tab switch. */
export function MessagesTab({
  ownerName,
  messages,
  sending,
  onSend,
}: {
  ownerName: string;
  messages: Message[];
  sending: boolean;
  /** resolve = sent (the composer clears); throw = keep the draft */
  onSend: (body: string) => Promise<void>;
}) {
  return (
    <Section
      title={`Conversation with ${ownerName}`}
      description="Shared thread: the client sees it on their Connect page, and the Client Relations Bot posts updates here."
    >
      <Card className="px-3 py-3 sm:px-4">
        <MessageThread
          className="h-[34rem]"
          viewer="employee"
          messages={messages}
          sending={sending}
          placeholder={`Write a message to ${ownerName}`}
          onSend={onSend}
        />
      </Card>
    </Section>
  );
}
