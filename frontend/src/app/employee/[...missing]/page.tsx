"use client";

import { notFound } from "next/navigation";

/**
 * Any address under /employee that no page matches. Next.js sends unmatched URLs to the root 404, outside the portal;
 * this catch-all hands them to app/employee/not-found.tsx instead, so the 404 renders inside the employee shell.
 * A Client Component like every page here: the portal layout is already streaming, so the status is 200 either way,
 * and a Server Component that throws trips a development-only React performance-track error.
 */
export default function EmployeeMissingPage(): never {
  notFound();
}
