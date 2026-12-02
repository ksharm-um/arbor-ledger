"use client";

import Link from "next/link";
import { Mail, Users } from "lucide-react";
import { Panel, Section } from "@/components/fx";
import { usePortal } from "@/components/providers/portal";
import { Badge, EmptyState, ErrorState, LoadingBlock, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { employeeApi } from "@/lib/api";
import { initials } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { User } from "@/lib/types";

const ROLES: { title: string; body: string }[] = [
  {
    title: "Controllers",
    body: "Own a set of clients, sign off on closes and make the policy calls the bots are not allowed to make.",
  },
  {
    title: "Client leads",
    body: "Own the client relationships: onboarding, expectations and the conversations that need a person.",
  },
  {
    title: "Accounting engineers",
    body: "Build, test and monitor the bots, their tools and the rules they learn.",
  },
  {
    title: "Security owner",
    body: "Runs the security program: access, guardrail policy and the audit trail.",
  },
];

/** People are initials in a circle (bots are numbered tiles). */
function Avatar({ user }: { user: User }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 select-none items-center justify-center rounded-full border border-line-2 bg-surface text-[0.6875rem] font-medium tracking-[0.01em] text-ink-2"
    >
      {user.initials || initials(user.name)}
    </span>
  );
}

/** The roster: firm staff first, then the client owners they serve; then who holds which judgment. */
export function TeamTab() {
  const { user: me } = usePortal();
  const users = useApi(() => employeeApi.users(), { topics: ["admin"], pollMs: 30000 });
  const clients = useApi(() => employeeApi.clients(), { topics: [], pollMs: 0 });

  const clientName = new Map((clients.data ?? []).map((row) => [row.client.id, row.client.name]));
  const rows = [...(users.data ?? [])].sort(
    (a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "employee" ? -1 : 1),
  );
  const staff = rows.filter((u) => u.role === "employee").length;

  return (
    <div className="space-y-10">
      <Section
        title="People"
        description="Everyone with a sign-in: firm staff and the client owners they serve."
        action={
          users.data ? (
            <span className="text-xs tabular-nums text-ink-3">
              {staff} staff · {rows.length - staff} client {rows.length - staff === 1 ? "user" : "users"}
            </span>
          ) : null
        }
      >
        <Panel padded={false} className="overflow-hidden">
          {users.loading && !users.data ? (
            <div className="p-4 sm:p-5">
              <LoadingBlock rows={6} />
            </div>
          ) : users.error && !users.data ? (
            <div className="p-4 sm:p-5">
              <ErrorState error={users.error} onRetry={() => void users.refresh()} />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState icon={<Users />} title="No users yet" description="People appear here once they are added to the firm." />
          ) : (
            <Table className="min-w-[52rem]">
              <THead>
                <Tr>
                  <Th>Name</Th>
                  <Th>Role</Th>
                  <Th>Title</Th>
                  <Th>Email</Th>
                  <Th>Works for</Th>
                </Tr>
              </THead>
              <TBody>
                {rows.map((user) => (
                  <Tr key={user.id}>
                    <Td className="py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar user={user} />
                        <div className="min-w-0">
                          <p className="flex min-w-0 items-center gap-2 text-[0.8125rem] font-medium leading-5 text-ink">
                            <span className="truncate">{user.name}</span>
                            {user.id === me.id ? <Badge tone="slate">You</Badge> : null}
                          </p>
                          <p className="font-mono text-[0.6875rem] leading-4 tracking-[-0.01em] text-ink-3">{user.id}</p>
                        </div>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap py-2.5 text-[0.8125rem] text-ink-2">{user.role === "employee" ? "Employee" : "Client"}</Td>
                    <Td className="whitespace-nowrap py-2.5 text-[0.8125rem] text-ink-2">{user.title}</Td>
                    <Td className="whitespace-nowrap py-2.5">
                      <a
                        href={`mailto:${user.email}`}
                        // padding plus the same negative margin: a 28px hit area without changing the row height
                        className="-my-1 inline-flex max-w-full items-center gap-1.5 rounded-[4px] py-1 text-[0.8125rem] leading-5 text-ink-2 underline decoration-line-2 underline-offset-[3px] transition-colors hover:text-ink hover:decoration-ink-3"
                      >
                        <Mail className="h-3.5 w-3.5 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
                        <span className="truncate">{user.email}</span>
                      </a>
                    </Td>
                    <Td className="py-2.5">
                      {user.client_id ? (
                        <Link
                          href={`/employee/clients/${encodeURIComponent(user.client_id)}`}
                          className="group inline-flex min-w-0 max-w-full flex-col rounded-[4px] underline-offset-[3px]"
                        >
                          <span className="truncate text-[0.8125rem] leading-5 text-ink-2 group-hover:text-ink group-hover:underline">
                            {clientName.get(user.client_id) ?? user.client_id}
                          </span>
                          <span className="font-mono text-[0.6875rem] leading-4 tracking-[-0.01em] text-ink-3">{user.client_id}</span>
                        </Link>
                      ) : (
                        <span className="text-[0.8125rem] text-ink-3">Firm</span>
                      )}
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Panel>
      </Section>

      <Section
        title="Who does what"
        description="Bots do the work. People hold the signature and judgment points."
        contentClassName="pt-0"
      >
        <ul className="grid divide-y divide-line @3xl:grid-cols-4 @3xl:divide-x @3xl:divide-y-0">
          {ROLES.map((role) => (
            <li key={role.title} className="min-w-0 py-3.5 @3xl:px-5 @3xl:py-4 @3xl:first:pl-0">
              <p className="text-[0.8125rem] font-semibold leading-5 text-ink">{role.title}</p>
              <p className="mt-1 text-[0.8125rem] leading-5 text-ink-3">{role.body}</p>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
