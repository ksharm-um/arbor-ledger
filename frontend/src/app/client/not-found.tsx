"use client";

import { PortalNotFound } from "@/components/shell/NotFound";

/** An unknown address under /client: the 404 inside the client shell (navigation and Ask Grok stay). */
export default function ClientNotFound() {
  return <PortalNotFound portal="client" />;
}
