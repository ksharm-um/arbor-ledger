"use client";

import type { ReactNode } from "react";
import { PortalProvider } from "@/components/providers/portal";
import { EmployeeShell } from "@/components/shell/EmployeeShell";

export default function EmployeeLayout({ children }: { children: ReactNode }) {
  return (
    <PortalProvider portal="employee">
      <EmployeeShell>{children}</EmployeeShell>
    </PortalProvider>
  );
}
