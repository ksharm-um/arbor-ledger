/** The destinations of both portals, in navigation order. One list feeds the shells and the command palette. */
import {
  BookOpen,
  Bot,
  ChartLine,
  FileText,
  House,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  Plug,
  Settings,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export interface Destination {
  href: string;
  label: string;
  icon: LucideIcon;
  /** match only the exact path (portal home) instead of nested routes */
  exact?: boolean;
  /** employee rail: consecutive destinations with the same group share a small label */
  group?: string;
}

export const CLIENT_DESTINATIONS: Destination[] = [
  { href: "/client", label: "Home", icon: House, exact: true },
  { href: "/client/todo", label: "To-do", icon: ListChecks },
  { href: "/client/finances", label: "Finances", icon: ChartLine },
  { href: "/client/documents", label: "Documents", icon: FileText },
  { href: "/client/connect", label: "Connect", icon: Plug },
];

export const EMPLOYEE_DESTINATIONS: Destination[] = [
  { href: "/employee", label: "Command Center", icon: LayoutDashboard, exact: true, group: "Operate" },
  { href: "/employee/clients", label: "Clients", icon: Users, group: "Operate" },
  { href: "/employee/workflows", label: "Workflows", icon: Workflow, group: "Operate" },
  { href: "/employee/workforce", label: "AI Workforce", icon: Bot, group: "Fleet" },
  { href: "/employee/knowledge", label: "Knowledge & Learning", icon: BookOpen, group: "Fleet" },
  { href: "/employee/messages", label: "Messages", icon: MessagesSquare, group: "Firm" },
  { href: "/employee/admin", label: "Firm admin", icon: Settings, group: "Firm" },
];
