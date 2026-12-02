"use client";

import { RouteError } from "@/components/shell/RouteError";

export default function ClientPortalError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError portal="client" error={error} retry={retry} />;
}
