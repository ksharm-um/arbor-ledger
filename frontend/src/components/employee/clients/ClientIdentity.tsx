"use client";

import { CopyButton } from "@/components/ui";
import { KeyValueStrip } from "@/components/fx";
import { dateLong, money, titleCase } from "@/lib/format";
import type { Client } from "@/lib/types";
import { cn } from "@/lib/utils";

/** "12-31" -> "Dec 31"; anything else is shown as the API sent it. */
function fiscalYearEnd(value: string | null | undefined): string {
  if (!value) return "—";
  const match = /^(\d{1,2})-(\d{1,2})$/.exec(value.trim());
  if (!match) return value;
  const date = new Date(2000, Number(match[1]) - 1, Number(match[2]));
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Services as one plain sentence-case list: "Bookkeeping, bill pay, receivables". */
function engagementWords(engagement: string[]): string {
  return engagement
    .map((item, index) => {
      // services arrive as display labels ("Month-end close"); only raw keys ("bill_pay") need tidying
      const label = item.includes("_") ? titleCase(item) : item;
      // later items read in sentence case, but acronyms ("AP automation") keep their capitals
      return index > 0 && /^[A-Z][a-z]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label;
    })
    .join(", ");
}

const CONTACT_LINK =
  "rounded-[3px] underline decoration-line-2 underline-offset-[3px] transition-colors hover:text-ink hover:decoration-ink-3";

function Contact({
  name,
  title,
  email,
  phone,
  inline = false,
}: {
  name: string;
  /** shown with the name when it adds something to the column label */
  title?: string | null;
  email: string | null;
  phone: string | null;
  /** a full-width row: address and phone share one line */
  inline?: boolean;
}) {
  // the address keeps its copy button beside it: a very long one is cut with an ellipsis (full text in the tooltip)
  const emailNode = email ? (
    <span className="inline-flex min-w-0 max-w-full items-center">
      <a href={`mailto:${email}`} title={email} className={cn(CONTACT_LINK, "min-w-0 truncate")}>
        {email}
      </a>
      {/* 28px on a phone, so it is a comfortable target next to the address; named for whose address it copies */}
      <CopyButton value={email} aria-label={`Copy ${name}'s email address`} className="ml-0.5 size-6 shrink-0 max-sm:size-7" />
    </span>
  ) : null;
  const phoneNode = phone ? (
    <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={cn(CONTACT_LINK, "tabular-nums")}>
      {phone}
    </a>
  ) : null;

  if (inline) {
    return (
      <div className="min-w-0">
        <p className="font-medium text-ink">
          {name}
          {title ? <span className="font-normal text-ink-3"> · {title}</span> : null}
        </p>
        {emailNode || phoneNode ? (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-4 text-xs leading-6 text-ink-3 max-sm:leading-7">
            {emailNode}
            {phoneNode}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div className="min-w-0">
      <p className="font-medium text-ink">{name}</p>
      {title ? <p className="text-xs leading-5 text-ink-3">{title}</p> : null}
      {emailNode ? <p className="mt-1 text-xs leading-5 text-ink-3">{emailNode}</p> : null}
      {phoneNode ? <p className="text-xs leading-5 text-ink-3">{phoneNode}</p> : null}
    </div>
  );
}

/**
 * Who the client is and who looks after them, as a ruled strip under the page title. From @3xl it is two strips of
 * three that line up as one grid, so each contact column is wide enough for an address and its copy button. Below
 * that the owner and the controller each get a full-width row; then, from @md, engagement gets one too and the three
 * terms share a row, and on a phone engagement and the terms fold two by two. Every strip after the first overlaps
 * the rule above it by a pixel, so the stack reads as one ruled block. The layouts not in use are display:none, so
 * only one copy of each link and button is ever focusable or announced.
 */
export function ClientIdentity({ client }: { client: Client }) {
  const controllerTitle =
    client.controller_title && client.controller_title.trim().toLowerCase() !== "controller" ? client.controller_title : null;
  const owner = (inline: boolean) => ({
    label: "Owner",
    value: <Contact inline={inline} name={client.owner_name} email={client.owner_email} phone={client.phone} />,
  });
  const controller = (inline: boolean) => ({
    label: "Controller",
    value: (
      <Contact
        inline={inline}
        name={client.controller_name}
        title={controllerTitle}
        email={client.controller_email}
        phone={client.controller_phone}
      />
    ),
  });
  const engagement = {
    label: "Engagement",
    value:
      client.engagement.length > 0 ? (
        <span className="text-ink-2">{engagementWords(client.engagement)}</span>
      ) : (
        <span className="text-ink-3">No services on file</span>
      ),
  };
  const terms = [
    {
      label: "Monthly fee",
      value: <span className="font-mono text-[0.8125rem] tabular-nums">{money(client.monthly_fee, { cents: false })}</span>,
    },
    { label: "Client since", value: dateLong(client.onboarded_at) },
    { label: "Fiscal year end", value: fiscalYearEnd(client.fiscal_year_end) },
  ];
  return (
    <div>
      <div className="@3xl:hidden">
        <KeyValueStrip items={[owner(true)]} />
        <KeyValueStrip items={[controller(true)]} className="-mt-px" />
        {/* a phone: engagement and the terms as two by two; a little wider: engagement on its own row, then the terms */}
        <div className="@md:hidden">
          <KeyValueStrip items={[engagement, ...terms]} className="-mt-px" />
        </div>
        <div className="hidden @md:block">
          <KeyValueStrip items={[engagement]} className="-mt-px" />
          <KeyValueStrip items={terms} className="-mt-px" />
        </div>
      </div>
      <div className="hidden @3xl:block">
        <KeyValueStrip items={[owner(false), controller(false), engagement]} />
        <KeyValueStrip items={terms} className="-mt-px" />
      </div>
    </div>
  );
}
