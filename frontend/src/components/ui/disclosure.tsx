import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

export function Disclosure({ title = "Details", children }: { title?: ReactNode; children: ReactNode }) {
  return (
    <details className="ui-disclosure">
      <summary><span>{title}</span><ChevronRight size={17} aria-hidden="true" /></summary>
      <div className="ui-disclosure-content">{children}</div>
    </details>
  );
}
