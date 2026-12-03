import type { ReactNode } from "react";
import "./gallery.css";

export default function DesignLayout({ children }: { children: ReactNode }) {
  return <div className="design-gallery">{children}</div>;
}
