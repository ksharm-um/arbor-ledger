"use client";

import { RouteError } from "@/components/shell/RouteError";

export default function EmployeePortalError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError portal="employee" error={error} retry={retry} />;
}
