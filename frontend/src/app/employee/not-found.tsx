"use client";

import { PortalNotFound } from "@/components/shell/NotFound";

/** An unknown address under /employee: the 404 inside the employee shell (rail, search and Ask Grok stay). */
export default function EmployeeNotFound() {
  return <PortalNotFound portal="employee" />;
}
