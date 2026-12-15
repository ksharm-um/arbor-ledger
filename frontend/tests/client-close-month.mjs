import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileFunction } from "node:vm";
import * as React from "react";
import * as runtime from "react/jsx-runtime";
import { createRoot } from "react-dom/client";
import ts from "typescript";

// React DOM owns the component tree and effects. The host only needs to store text and children.
class Element extends EventTarget {
  nodeType = 1;
  children = [];
  constructor(tagName, ownerDocument) {
    super();
    this.tagName = tagName;
    this.ownerDocument = ownerDocument;
  }
  setAttribute() {}
  removeAttribute() {}
  appendChild(node) { this.children.push(node); }
  insertBefore(node, before) { this.children.splice(this.children.indexOf(before), 0, node); }
  removeChild(node) { this.children.splice(this.children.indexOf(node), 1); }
  set textContent(text) { this.children = [{ nodeValue: text }]; }
  get textContent() { return this.children.map((node) => node.nodeValue ?? node.textContent).join(""); }
  find(tag) {
    if (this.tagName === tag) return this;
    for (const child of this.children) {
      const match = child.find?.(tag);
      if (match) return match;
    }
  }
}

function mount(t) {
  const polls = new Set();
  globalThis.window = Object.assign(new EventTarget(), {
    HTMLIFrameElement: class {},
    setInterval(fn) { polls.add(fn); return fn; },
    clearInterval(fn) { polls.delete(fn); },
  });
  globalThis.document = Object.assign(new EventTarget(), {
    createElement(tag) { return new Element(tag, this); },
    createTextNode: (nodeValue) => ({ nodeType: 3, nodeValue }),
  });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  const root = createRoot(host);
  t.after(async () => {
    await React.act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    delete globalThis.document;
    delete globalThis.window;
  });

  const requests = {};
  const defer = (name) => (period) => {
    requests[name] = { period, ...Promise.withResolvers() };
    return requests[name].promise;
  };
  const clientApi = {
    closePackage: defer("close"), pnl: defer("pnl"),
    overview: () => new Promise(() => {}), todos: async () => ({ pending: [] }),
  };
  let retry;
  const empty = () => null;
  const imports = {
    react: React, "react/jsx-runtime": runtime,
    "@/lib/api": { clientApi },
    "@/lib/format": { cn: () => "", toDate: () => null },
    "@/components/providers/portal": { usePortal: () => ({ meta: {} }), useLive() {} },
    "@/components/client/home/kpi-tiles": { KpiTilesSkeleton: empty },
    "@/components/shell": { AskGrokButton: empty },
    "@/components/ui": {
      Button: empty, Card: empty, Skeleton: empty, LoadingBlock: () => "Loading close",
      ErrorState({ error, onRetry }) { retry = onRetry; return error.message; },
    },
    "@/components/fx": {
      RevealGroup: ({ children }) => children,
      Figure: ({ value, format }) => format === "percent" ? `${value * 100}%` : `$${value}`,
    },
    "./parts": { MarkerLine: empty },
  };
  function load(fileName) {
    const source = readFileSync(new URL(`../src/${fileName}`, import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    const exports = {};
    compileFunction(outputText, ["require", "exports"], { filename: fileName })((name) => imports[name] ?? {}, exports);
    return exports;
  }
  imports["@/lib/hooks"] = load("lib/hooks.ts");
  const { OverviewTab } = load("components/client/finances/overview-tab.tsx");

  // The profiler runs after DOM updates but before useApi starts its requests in passive effects.
  const commits = [];
  function onRender() {
    const rows = host.find("dl")?.children ?? [];
    commits.push({
      heading: host.find("header").find("p").textContent,
      text: host.textContent,
      figures: Object.fromEntries(rows.map(({ children: [label, amount] }) => [label.textContent, amount.textContent])),
      request: requests.pnl,
    });
  }
  return {
    requests,
    get view() { return commits.at(-1); },
    async select({ period, label }) {
      const previous = requests.pnl;
      commits.length = 0;
      const tab = React.createElement(OverviewTab, { period, periodLabel: label });
      await React.act(async () => root.render(React.createElement(React.Profiler, { id: "overview", onRender }, tab)));
      assert.equal(commits[0].request, previous);
      assert.notEqual(requests.pnl, previous);
      assert.equal(requests.pnl.period, period);
      assert.equal(requests.close.period, period);
      for (const view of commits) {
        assert.ok(view.heading.startsWith(label), view.heading);
        checkLoading(view);
      }
      return { ...requests };
    },
    poll: () => React.act(async () => { for (const fn of polls) fn(); }),
    retry: () => React.act(async () => retry()),
  };
}

const november = { period: "2026-11", label: "November 2026", status: "closed" };
const october = { period: "2026-10", label: "October 2026", status: "closed" };
const novPnl = { ...november, total_revenue: 500, total_cogs: 150, total_expenses: 30, net_income: 320, gross_margin: 0.7 };
const octPnl = { ...october, total_revenue: 800, total_cogs: 320, total_expenses: 90, net_income: 390, gross_margin: 0.6 };
const novFigures = { Revenue: "$500", Costs: "$180", Profit: "$320", "Gross margin": "70%" };
const octFigures = { Revenue: "$800", Costs: "$410", Profit: "$390", "Gross margin": "60%" };
const reply = (request, data) => React.act(async () => request.resolve(data));
const fail = (request) => React.act(async () => request.reject(new Error("P&L unavailable")));

function checkLoading(view) {
  assert.deepEqual(view.figures, {}, view.heading);
  assert.match(view.text, /Loading the month's numbers/);
}

test("the new close label never appears over the previous month's figures", async (t) => {
  const tab = mount(t);
  const nov = await tab.select(november);
  await reply(nov.close, november);
  await reply(nov.pnl, novPnl);
  assert.deepEqual(tab.view.figures, novFigures);

  const oct = await tab.select(october);
  await reply(oct.close, october);
  assert.ok(tab.view.heading.startsWith(october.label));
  assert.match(tab.view.text, /books for October 2026 are final/);
  checkLoading(tab.view);
  await reply(oct.pnl, octPnl);
  assert.deepEqual(tab.view.figures, octFigures);
});

test("rapid month changes ignore late replies and allow P&L to finish before close", async (t) => {
  const tab = mount(t);
  const first = await tab.select(november);
  const oct = await tab.select(october);
  const current = await tab.select(november);

  await reply(first.close, november);
  await reply(first.pnl, novPnl);
  checkLoading(tab.view);
  await reply(current.pnl, novPnl);
  assert.match(tab.view.text, /Loading close/);
  assert.deepEqual(tab.view.figures, novFigures);

  await reply(current.close, november);
  await reply(oct.close, october);
  await reply(oct.pnl, octPnl);
  assert.ok(tab.view.heading.startsWith(november.label));
  assert.match(tab.view.text, /books for November 2026 are final/);
  assert.deepEqual(tab.view.figures, novFigures);
});

test("retry loads only the failed P&L and polling keeps valid figures until new ones arrive", async (t) => {
  const tab = mount(t);
  const nov = await tab.select(november);
  await reply(nov.pnl, novPnl);
  assert.deepEqual(tab.view.figures, novFigures);
  const oct = await tab.select(october);
  await reply(oct.close, october);
  await fail(oct.pnl);
  assert.match(tab.view.text, /P&L unavailable/);
  assert.match(tab.view.text, /books for October 2026 are final/);
  assert.deepEqual(tab.view.figures, {});

  await tab.retry();
  assert.equal(tab.requests.close, oct.close);
  assert.notEqual(tab.requests.pnl, oct.pnl);
  assert.equal(tab.requests.pnl.period, october.period);
  assert.doesNotMatch(tab.view.text, /P&L unavailable/);
  checkLoading(tab.view);
  const retried = tab.requests.pnl;
  await reply(retried, octPnl);
  assert.deepEqual(tab.view.figures, octFigures);

  await tab.poll();
  assert.notEqual(tab.requests.pnl, retried);
  assert.equal(tab.requests.pnl.period, october.period);
  assert.deepEqual(tab.view.figures, octFigures);
  await fail(tab.requests.pnl);
  assert.doesNotMatch(tab.view.text, /P&L unavailable/);
  assert.deepEqual(tab.view.figures, octFigures);

  await tab.poll();
  await reply(tab.requests.pnl, { ...octPnl, total_expenses: 100, net_income: 380 });
  assert.deepEqual(tab.view.figures, { ...octFigures, Costs: "$420", Profit: "$380" });
});
