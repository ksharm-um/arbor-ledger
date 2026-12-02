"use client";

import type { ReactNode } from "react";
import { PortalProvider } from "@/components/providers/portal";
import { ClientShell } from "@/components/shell/ClientShell";

export default function ClientLayout({ children }: { children: ReactNode }) {
  return (
    <PortalProvider portal="client">
      <ClientShell>{children}</ClientShell>
    </PortalProvider>
  );
}
