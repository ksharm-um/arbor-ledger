"use client";

/** Design-system reference: every token and kit piece in both themes. Not linked from the product navigation. */
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Download, FileText, Inbox, Plus, RefreshCw, Search, ShieldAlert } from "lucide-react";
import {
  Badge,
  Button,
  Callout,
  Card,
  CardHeader,
  EmptyState,
  Field,
  IconButton,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  Skeleton,
  Stat,
  StatStrip,
  Switch,
  Table,
  Tabs,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@/components/ui";
import { ArborMark, Logo } from "@/components/shell/Logo";
import { ThemeScope, type ThemeName } from "@/lib/theme";

const REFERENCE_ROUTES: { href: string; label: string }[] = [
  { href: "/design/fx-core", label: "Signature: structure" },
  { href: "/design/fx-agentic", label: "Signature: bots, decisions, money" },
  { href: "/design/domain-a", label: "Domain: status, actors, steps, feed" },
  { href: "/design/domain-b", label: "Domain: charts, statements, documents" },
  { href: "/design/vendor/rb-confirm", label: "React Bits: confirm and agents" },
  { href: "/design/vendor/rb-controls", label: "React Bits: controls" },
  { href: "/design/vendor/rb-surfaces", label: "React Bits: surfaces" },
  { href: "/design/vendor/rb-text", label: "React Bits: text" },
  { href: "/design/vendor/rb-backgrounds-1", label: "React Bits: backgrounds 1" },
  { href: "/design/vendor/rb-backgrounds-2", label: "React Bits: backgrounds 2" },
  { href: "/design/vendor/magicui", label: "Magic UI" },
  { href: "/design/vendor/registry", label: "21st.dev listings" },
  { href: "/design/vendor/uiverse", label: "Uiverse" },
];

const SWATCHES: { name: string; className: string }[] = [
  { name: "canvas", className: "bg-canvas" },
  { name: "surface", className: "bg-surface" },
  { name: "raised", className: "bg-raised" },
  { name: "well", className: "bg-well" },
  { name: "ink", className: "bg-ink" },
  { name: "ink-2", className: "bg-ink-2" },
  { name: "ink-3", className: "bg-ink-3" },
  { name: "ink-4", className: "bg-ink-4" },
  { name: "accent", className: "bg-accent" },
  { name: "leaf", className: "bg-leaf" },
  { name: "warn", className: "bg-warn" },
  { name: "info", className: "bg-info" },
  { name: "danger", className: "bg-danger" },
];

function Specimen({ theme }: { theme: ThemeName }) {
  const [tab, setTab] = useState("review");
  const [on, setOn] = useState(true);
  return (
    <ThemeScope theme={theme} className="min-w-0 flex-1 bg-canvas p-8">
      <div className="mb-8 flex items-center gap-8">
        <Logo />
        <ArborMark size={56} />
        <ArborMark size={16} className="text-ink" />
      </div>
      <PageHeader
        eyebrow={`Theme · ${theme}`}
        title={theme === "paper" ? "Good afternoon, Maya" : "Command Center"}
        subtitle="One typeface, hairlines, tabular figures. Colour only says whose move it is."
        actions={
          <>
            <Button variant="secondary" icon={<Download />}>
              Export
            </Button>
            <Button iconRight={<ArrowRight />}>Start close</Button>
          </>
        }
      />

      <div className="mb-8 grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5">
        {SWATCHES.map((s) => (
          <div key={s.name} className="min-w-0">
            <div className={`h-9 rounded-md border border-line ${s.className}`} />
            <p className="ui-label mt-1.5 truncate">{s.name}</p>
          </div>
        ))}
      </div>

      <div className="mb-8 space-y-3">
        <p className="ui-label">Type</p>
        <p className="text-5xl font-semibold leading-none tracking-[-0.04em]">Books that close themselves.</p>
        <p className="ui-figure text-5xl">$74,783.03</p>
        <p className="text-sm text-ink-2">
          Body 14 / Geist. Secondary copy sits at ink-2, <span className="text-ink-3">tertiary at ink-3</span>,{" "}
          <span className="text-ink-4">and disabled at ink-4.</span>
        </p>
        <p className="ui-mono text-xs text-ink-3">WF-2016 · execute_payment · ACH-20261127-0071 · 14:02:11</p>
      </div>

      <div className="mb-8 flex flex-wrap items-center gap-2">
        <Button icon={<Check />}>Approve</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Reject</Button>
        <Button variant="success">Authorize</Button>
        <Button size="sm" variant="secondary" icon={<Plus />}>
          Small
        </Button>
        <Button size="lg" iconRight={<ArrowRight />}>
          Enter as Maya
        </Button>
        <Button loading>Saving</Button>
        <IconButton label="Refresh" icon={<RefreshCw />} />
        <IconButton label="Search" icon={<Search />} variant="outline" />
      </div>

      <div className="mb-8 flex flex-wrap items-center gap-2">
        <Badge tone="slate">Draft</Badge>
        <Badge tone="emerald" dot>
          A · Automate
        </Badge>
        <Badge tone="amber" dot>
          B · Employee review
        </Badge>
        <Badge tone="blue" dot>
          C · Client authorize
        </Badge>
        <Badge tone="rose" dot>
          D · Blocked
        </Badge>
        <Badge tone="violet" icon={<FileText />}>
          Controller
        </Badge>
        <span className="ui-kbd">⌘K</span>
      </div>

      <StatStrip className="mb-4">
        <Stat bare label="Cash in the bank" value="$74.8k" delta={{ value: "+$7.6k", direction: "up" }} sub="vs. 30 days ago" />
        <Stat bare label="Gross margin" value="57.0%" delta={{ value: "-5.0 pts", direction: "down" }} sub="62.0% last month" />
        <Stat bare label="Bills to pay" value="$25.4k" sub="Due in the next 7 days" visual={<ProgressBar value={0.62} tone="amber" />} />
      </StatStrip>

      <div className="mb-8 grid grid-cols-2 gap-4">
        <Stat label="Decisions waiting" value="3" sub="Oldest 2h ago" delta={{ value: "+1", direction: "up", good: false }} />
        <Stat label="Automation rate" value="82%" sub="No human touch" visual={<ProgressBar value={0.82} />} href="/design" />
      </div>

      <Card padded={false} className="mb-8">
        <CardHeader inset title="Open bills" subtitle="Approved and waiting for a payment run" icon={<FileText />} action={<Button size="sm" variant="ghost">View all</Button>} />
        <Tabs
          className="px-3"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "review", label: "Needs review", count: 3 },
            { id: "client", label: "Waiting on client", count: 1 },
            { id: "done", label: "Done", count: null },
          ]}
        />
        <Table>
          <THead>
            <Tr>
              <Th>Vendor</Th>
              <Th>Status</Th>
              <Th>Due</Th>
              <Th numeric>Amount</Th>
            </Tr>
          </THead>
          <TBody>
            <Tr selected>
              <Td className="font-medium text-ink">Great Lakes Restaurant Supply</Td>
              <Td>
                <Badge tone="amber" dot>
                  Employee review
                </Badge>
              </Td>
              <Td>Dec 12</Td>
              <Td numeric>8,450.00</Td>
            </Tr>
            <Tr onClick={() => undefined}>
              <Td className="font-medium text-ink">Cordillera Green Coffee</Td>
              <Td>
                <Badge tone="blue" dot>
                  Client authorize
                </Badge>
              </Td>
              <Td>Dec 09</Td>
              <Td numeric>4,024.00</Td>
            </Tr>
            <Tr onClick={() => undefined}>
              <Td className="font-medium text-ink">Packline Packaging</Td>
              <Td>
                <Badge tone="rose" dot>
                  Blocked
                </Badge>
              </Td>
              <Td>Dec 05</Td>
              <Td numeric>1,136.50</Td>
            </Tr>
          </TBody>
        </Table>
      </Card>

      <div className="mb-8 grid grid-cols-2 gap-4">
        <Card>
          <CardHeader title="Form controls" />
          <div className="space-y-4">
            <Field label="Amount" hint="USD" required>
              <Input defaultValue="8,450.00" />
            </Field>
            <Field label="Account">
              <Select defaultValue="1500">
                <option value="1500">1500 Equipment</option>
                <option value="5030">5030 Cafe Supplies</option>
              </Select>
            </Field>
            <Field label="Note" error="A note is required to reject">
              <Input placeholder="Why?" />
            </Field>
            <Switch checked={on} onChange={setOn} label="Policy enabled" description="POL-B1 capitalization threshold" />
            <div className="space-y-2">
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="w-4/5" />
            </div>
          </div>
        </Card>
        <div className="space-y-4">
          <Callout tone="warning" title="1 item needs you" action={<Button size="sm" variant="secondary">View</Button>}>
            Receipt needed: $148.00 on Nov 24.
          </Callout>
          <Callout tone="danger" title="Bank details changed" icon={<ShieldAlert />}>
            Packline remit-to ends 4471, vendor file says 9026. Verify by phone.
          </Callout>
          <Callout tone="ai" title="Why is margin down?">
            Green coffee cost rose faster than revenue this month.
          </Callout>
          <Card padded={false}>
            <EmptyState icon={<Inbox />} title="Nothing is waiting on you" description="When a bot reaches a judgment point it lands here." />
          </Card>
        </div>
      </div>

      <div className="relative h-28 overflow-hidden rounded-[var(--r-card)] border border-line bg-surface">
        <div className="tx-ledger absolute inset-0" />
        <div className="tx-dots mask-fade-r absolute inset-y-0 left-0 w-1/2" />
        <p className="ui-label absolute bottom-3 left-4">Textures · tx-ledger + tx-dots</p>
      </div>
    </ThemeScope>
  );
}

export default function DesignPage() {
  return (
    <div className="min-h-dvh">
      <ThemeScope theme="console" root className="border-b border-line bg-canvas px-8 py-5">
        <p className="ui-label mb-3">Arbor Ledger design system · reference pages</p>
        <nav aria-label="Design reference pages" className="flex flex-wrap gap-x-5 gap-y-2">
          {REFERENCE_ROUTES.map((route) => (
            <Link key={route.href} href={route.href} className="text-[0.8125rem] text-ink-2 underline-offset-4 hover:text-ink hover:underline">
              {route.label}
            </Link>
          ))}
        </nav>
      </ThemeScope>
      <div className="flex flex-col xl:flex-row">
        <Specimen theme="paper" />
        <Specimen theme="console" />
      </div>
    </div>
  );
}
