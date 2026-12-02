"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Card, ErrorState, IconButton, LoadingBlock, PageHeader, Tabs } from "@/components/ui";
import { RevealGroup, Section } from "@/components/fx";
import { useApi } from "@/lib/hooks";
import { employeeApi } from "@/lib/api";
import type { Rule } from "@/lib/types";
import { LearningLoop } from "@/components/employee/knowledge/learning-loop";
import { MetricsPanel, MetricsSkeleton } from "@/components/employee/knowledge/metrics-panel";
import { PoliciesTab } from "@/components/employee/knowledge/policies-tab";
import { ReviewQueue } from "@/components/employee/knowledge/review-queue";
import { RuleDrawer } from "@/components/employee/knowledge/rule-drawer";
import { RulesTab } from "@/components/employee/knowledge/rules-tab";
import { SkillsTab } from "@/components/employee/knowledge/skills-tab";
import { useHashTarget, writeHash } from "@/components/employee/knowledge/util";

type KnowledgeTab = "review" | "rules" | "policies" | "skills";
const TABS: KnowledgeTab[] = ["review", "rules", "policies", "skills"];

export default function KnowledgePage() {
  const { data, error, loading, refreshing, refresh, setData } = useApi(() => employeeApi.knowledge(), {
    topics: ["knowledge", "approvals"],
  });

  const [tab, setTab] = useState<KnowledgeTab>("review");
  const [ruleId, setRuleId] = useState<string | null>(null);

  // deep links: /employee/knowledge#rules selects a tab, /employee/knowledge#RULE-003 opens that rule
  useHashTarget((hash) => {
    if ((TABS as string[]).includes(hash)) setTab(hash as KnowledgeTab);
    else if (/^RULE-/i.test(hash)) {
      setTab("rules");
      setRuleId(hash.toUpperCase());
    }
  });

  const selectTab = (id: string) => {
    setTab(id as KnowledgeTab);
    writeHash(id === "review" ? null : id);
  };

  /** A mutation returned the new version of a rule: show it at once, then reconcile with the server. */
  const applyRule = (rule: Rule) => {
    if (data) {
      const known = data.rules.some((r) => r.id === rule.id);
      setData({ ...data, rules: known ? data.rules.map((r) => (r.id === rule.id ? rule : r)) : [rule, ...data.rules] });
    }
    void refresh();
  };

  const selectedRule = ruleId && data ? (data.rules.find((r) => r.id === ruleId) ?? null) : null;
  const selectedSource =
    selectedRule?.feedback_id && data ? (data.feedback.find((f) => f.id === selectedRule.feedback_id) ?? null) : null;

  const reviewCount = data
    ? data.rules.filter((r) => r.status === "proposed").length + data.feedback.filter((f) => f.status === "captured").length
    : null;

  const view = loading && !data ? "loading" : error && !data ? "error" : data ? "ready" : "none";

  return (
    <>
      <PageHeader title="Knowledge & Learning" subtitle="Scoped, evaluated improvements, not autonomous model retraining." />

      {/*
        The work comes first: the loop is a compact row of counts, then the tabs with the review queue. The metrics
        are about how learning is going, so they follow the tabs instead of standing between the employee and the queue.
      */}
      <RevealGroup className="space-y-8">
        <LearningLoop key="loop" knowledge={data} failed={view === "error"} />

        {view === "loading" ? (
          <Card key="tabs-loading">
            <LoadingBlock rows={8} />
          </Card>
        ) : null}
        {view === "loading" ? (
          <Section key="metrics-loading" title="Learning metrics">
            <MetricsSkeleton />
          </Section>
        ) : null}

        {view === "error" ? <ErrorState key="error" error={error} onRetry={refresh} /> : null}

        {view === "ready" && data ? (
          <section key="tabs" aria-label="Knowledge base" className="space-y-6">
            {/* the tab bar's trailing slot holds the manual refresh; the hairline runs on under it */}
            <div className="flex items-stretch">
              <Tabs
                label="Knowledge base"
                value={tab}
                onChange={selectTab}
                className="min-w-0 flex-1"
                tabs={[
                  { id: "review", label: "Review queue", count: reviewCount },
                  { id: "rules", label: "Rules", count: data.rules.length },
                  { id: "policies", label: "Policies", count: data.policies.length },
                  { id: "skills", label: "Skills", count: data.skills.length },
                ]}
              />
              <div className="flex shrink-0 items-center border-b border-line pl-2">
                <IconButton
                  label="Refresh"
                  size="sm"
                  icon={<RefreshCw />}
                  loading={refreshing}
                  onClick={() => void refresh()}
                  disabled={refreshing || loading}
                />
              </div>
            </div>

            {tab === "review" ? (
              <ReviewQueue knowledge={data} onRuleChanged={applyRule} onOpenRule={setRuleId} onRefresh={refresh} />
            ) : null}
            {tab === "rules" ? <RulesTab rules={data.rules} selectedId={ruleId} onSelect={setRuleId} /> : null}
            {tab === "policies" ? <PoliciesTab policies={data.policies} onChanged={refresh} /> : null}
            {tab === "skills" ? <SkillsTab skills={data.skills} /> : null}
          </section>
        ) : null}

        {view === "ready" && data ? (
          <Section key="metrics" title="Learning metrics">
            <MetricsPanel metrics={data.metrics} />
          </Section>
        ) : null}
      </RevealGroup>

      <RuleDrawer rule={selectedRule} source={selectedSource} onClose={() => setRuleId(null)} onChanged={applyRule} />
    </>
  );
}
