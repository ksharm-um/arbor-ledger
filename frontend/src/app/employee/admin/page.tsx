"use client";

import { StatusText } from "@/components/domain";
import { AuditLogTab } from "@/components/employee/admin/audit-log-tab";
import { DemoControlsTab } from "@/components/employee/admin/demo-controls-tab";
import { IntegrationsTab } from "@/components/employee/admin/integrations-tab";
import { TeamTab } from "@/components/employee/admin/team-tab";
import { useHash } from "@/components/employee/admin/use-hash";
import { usePortal } from "@/components/providers/portal";
import { PageHeader, Tabs } from "@/components/ui";

const TABS = [
  { id: "integrations", label: "Integrations" },
  { id: "demo", label: "Demo controls" },
  { id: "audit", label: "Audit log" },
  { id: "team", label: "Team" },
];

export default function FirmAdminPage() {
  const { meta } = usePortal();
  const [hash, setHash] = useHash();
  const tab = TABS.some((t) => t.id === hash) ? hash : "integrations";

  return (
    <div>
      {/*
        No eyebrow: the firm's name is already the logo, and the title lines up with the other portal pages. No AI-mode
        badge either: Integrations opens on the driver running bot work now, and the sidebar names it on every page.
      */}
      <PageHeader
        title="Firm admin"
        subtitle="Connect Grok, control the demo, review the audit trail and see who is on the team."
        actions={
          meta.system_paused ? (
            <StatusText tone="rose" className="font-medium text-danger-fg">
              Bots paused
            </StatusText>
          ) : undefined
        }
      />
      <Tabs tabs={TABS} value={tab} onChange={setHash} label="Firm admin sections" />
      <div role="tabpanel" aria-label={TABS.find((t) => t.id === tab)?.label} className="pt-6 sm:pt-8">
        {tab === "integrations" ? <IntegrationsTab /> : null}
        {tab === "demo" ? <DemoControlsTab /> : null}
        {tab === "audit" ? <AuditLogTab /> : null}
        {tab === "team" ? <TeamTab /> : null}
      </div>
    </div>
  );
}
