/**
 * Arbor Ledger domain components - import everything from "@/components/domain".
 * Usage reference with one example per export: docs/FRONTEND_KIT_DOMAIN.md
 */
export { StatusChip, GuardrailBadge, HealthChip, DriverBadge, AiModeBadge, PulseDot, statusInfo, useStatusViewer, GUARDRAIL_TONE } from "./chips";
export type { StatusKind } from "./chips";
export { Marker, StatusText } from "./chips";

export { BotAvatar, BotChip, ActorChip, resolveBot, actorColor } from "./actors";
export type { ActorType, AvatarSize } from "./actors";
export type { BotState } from "./actors";

export { WorkflowStepper } from "./workflow-stepper";

export { ActivityFeed } from "./activity-feed";

export { DocumentPreview, ExtractionFields } from "./documents";

export { JournalEntryTable } from "./journal";

export { Money, Delta } from "./money";

export { BarChart, Sparkline, AgingBars } from "./charts";
export type { BarGroup, BarSeriesValue } from "./charts";

export { PnLTable, BalanceSheetTable, CashFlowTable, TrialBalanceTable } from "./reports";

export { RuleSummary, TestResults, ruleSentence, ruleParts } from "./rules";

export { CloseChecklist, VarianceTable, ExceptionsList, ReconciliationCard } from "./close";

export { MessageThread } from "./message-thread";
