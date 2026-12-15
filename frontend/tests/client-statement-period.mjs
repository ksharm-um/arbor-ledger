import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { compileFunction } from "node:vm";
import { act, createElement, Profiler } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import ts from "typescript";

// React DOM handles updates and click delegation. Keep the text and buttons in memory.
class Element extends EventTarget {
  nodeType = 1;
  children = [];
  style = {};
  constructor(tagName, ownerDocument) {
    super();
    this.tagName = tagName;
    this.ownerDocument = ownerDocument;
  }
  setAttribute() {}
  removeAttribute() {}
  appendChild(node) { this.children.push(node); }
  removeChild(node) { this.children.splice(this.children.indexOf(node), 1); }
  insertBefore(node, before) { this.children.splice(this.children.indexOf(before), 0, node); }
  set textContent(text) { this.children = [{ nodeValue: text }]; }
  get textContent() { return this.children.map((node) => node.nodeValue ?? node.textContent).join(""); }
  get buttons() { return this.tagName === "button" ? [this] : this.children.flatMap((node) => node.buttons ?? []); }
}

function loadTab(file, name, clientApi, page) {
  const require = createRequire(import.meta.url);
  const empty = () => null;
  const content = ({ children }) => children;
  const imports = {
    "@/lib/api": { clientApi }, "@/components/providers/portal": { useLive() {}, usePortal: () => page },
    get "@/lib/balance-sheet-csv"() { return load("lib/balance-sheet-csv.ts"); },
    "@/components/fx": { Reveal: content, RevealGroup: content, Figure: ({ value }) => `$${value}` },
    "./ledger-drawer": {
      LedgerDrawer: ({ target, period, periodLabel }) => target && `Ledger ${target.code} ${target.name} ${period} ${periodLabel}`,
    },
    "lucide-react": { Download: empty, ArrowRight: empty, Check: empty, AlertTriangle: empty, RefreshCw: empty },
    "next/link": {}, "./spinner": { Spinner: empty }, "./tone": {}, "./bots": {}, "@/lib/bots": {},
  };
  function load(fileName, resolve = (id) => imports[id] ?? require(id)) {
    const source = readFileSync(new URL(`../src/${fileName}`, import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    const exports = {};
    compileFunction(outputText, ["require", "exports"], { filename: fileName })(resolve, exports);
    return exports;
  }
  imports["@/lib/hooks"] = load("lib/hooks.ts");
  imports["@/lib/format"] = imports["@/lib/utils"] = load("lib/format.ts");
  imports["./shared"] = load("components/domain/shared.tsx");
  imports["@/components/domain"] = load("components/domain/reports.tsx");
  imports["./button"] = load("components/ui/button.tsx");
  imports["@/components/ui"] = { ...imports["./button"], ...load("components/ui/feedback.tsx"), Card: content, Spinner: empty };
  imports["./parts"] = load("components/client/finances/parts.tsx");
  imports["./export"] = load("components/client/finances/export.ts");
  const tab = load(`components/client/finances/${file}-tab.tsx`);
  if (!page) return tab[name];

  // Render the balance sheet through Finances so the request and the prefill share the same selection.
  const pageImports = {
    "@/components/client/finances/balance-sheet-tab": tab,
    "@/components/client/finances/use-hash-tab": { useHashTab: () => ["balance-sheet", null, true] },
    "@/lib/hooks": { useApi: () => ({ data: page.periods }) },
    "@/components/ui": { PageHeader: ({ actions }) => createPortal(actions, page.header), Select: empty, Tabs: empty },
    "@/components/domain": { statusInfo: () => ({ label: "Open" }) },
    "@/components/shell": { AskGrokButton: ({ prefill }) => createElement("button", null, prefill) },
    "lucide-react": { CalendarDays: empty },
  };
  return load("app/client/finances/page.tsx", (id) =>
    pageImports[id] ?? imports[id] ?? (id.startsWith("@/components/client/finances/") ? {} : require(id))
  ).default;
}

const feb = { period: "2024-02", label: "February 2024", asOf: "2024-02-29", date: "Feb 29, 2024" };
const mar = { period: "2024-03", label: "March 2024", asOf: "2024-03-31", date: "Mar 31, 2024" };
const apr = { period: "2024-04", label: "April 2024", asOf: "2024-04-30", date: "Apr 30, 2024" };

function sample(method, { period, label, asOf }, amount) {
  const line = { code: "1100", name: `Sample ${period}`, amount, prior: null };
  if (method === "pnl") return {
    period, label, revenue: [line], cogs: [], expenses: [], prior: null, prior_period: null,
    total_revenue: amount, total_cogs: 0, gross_profit: amount, gross_margin: 1, total_expenses: 0, net_income: amount,
  };
  if (method === "balanceSheet") return {
    as_of: asOf, balanced: true, assets: [line], liabilities: [], equity: [{ ...line, code: "3000", name: "Capital" }],
    total_assets: amount, total_liabilities: 0, total_equity: amount,
  };
  return { period, label, opening_cash: 0, inflows: [line], outflows: [], net_change: amount, closing_cash: amount };
}

for (const [file, name, method, section] of [
  ["pnl", "PnlTab", "pnl", "Revenue,1100"],
  ["balance-sheet", "BalanceSheetTab", "balanceSheet", "Assets,1100"],
  ["cash-flow", "CashFlowTab", "cashFlow", "Cash in"],
]) {
  test(`${name} shows and exports only the selected period`, async (t) => {
    let request, poll, download;
    const balance = method === "balanceSheet";
    const page = balance ? { client: { name: "Test Co" }, meta: { period: "2026-11", today: "2026-11-14" } } : null;
    const Tab = loadTab(file, name, {
      [method](date) {
        request = { date, ...Promise.withResolvers() };
        return request.promise;
      },
    }, page);
    const link = { click() { download = { filename: this.download, blob: resolveObjectURL(this.href) }; }, remove() {} };
    globalThis.document = Object.assign(new EventTarget(), {
      createElement(tag) { return tag === "a" ? link : new Element(tag, this); },
      createTextNode: (nodeValue) => ({ nodeType: 3, nodeValue }),
      body: { appendChild() {} },
    });
    globalThis.window = Object.assign(new EventTarget(), {
      HTMLIFrameElement: class {}, setInterval(fn) { poll = fn; return fn; }, clearInterval() {},
    });
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement("div");
    if (page) page.header = document.createElement("header");
    const root = createRoot(host);
    t.after(async () => {
      await act(async () => root.unmount());
      delete globalThis.IS_REACT_ACT_ENVIRONMENT;
      delete globalThis.window;
      delete globalThis.document;
    });

    function click(label) {
      const button = host.buttons.find((node) => node.textContent.includes(label));
      assert.ok(button, label);
      const event = new Event("click", { bubbles: true });
      Object.defineProperty(event, "target", { value: button });
      host.dispatchEvent(event);
    }
    async function exportCsv() {
      download = undefined;
      if (host.textContent.includes("Export CSV")) click("Export CSV");
      if (!download) return;
      return { filename: download.filename, rows: (await download.blob.text()).split("\n") };
    }

    const dateFor = (month) => balance ? month?.asOf : month.period;
    const reply = (req, month, amount) => act(async () => req.resolve(sample(method, month, amount)));
    const fail = (req) => act(async () => req.reject(new Error("Statement unavailable")));

    async function select(month) {
      const previous = request;
      // The first commit precedes the passive effect that requests the new month.
      const commits = [];
      const onRender = () => commits.push({ request, text: host.textContent });
      const { period, label } = month ?? {};
      if (page) page.periods = month ? [{ period, label, status: "open" }] : [];
      const tab = createElement(Tab, page ? null : { period, periodLabel: label, clientName: "Test Co" });
      await act(async () => root.render(createElement(Profiler, { id: name, onRender }, tab)));
      assert.equal(commits[0].request, previous);
      assert.notEqual(request, previous);
      assert.equal(request.date, dateFor(month));
      const csv = await exportCsv();
      for (const { text } of commits) assert.deepEqual({ text, csv }, { text: "Loading…", csv: undefined });
      return request;
    }

    async function refresh(month) {
      const previous = request;
      await act(async () => poll());
      assert.notEqual(request, previous);
      assert.equal(request.date, dateFor(month));
      return request;
    }

    async function checkReport(month, amount) {
      assert.ok(host.textContent.includes(balance ? `As of ${month.date}` : month.label));
      assert.ok(host.textContent.includes(`Sample ${month.period}`));
      assert.ok(host.textContent.includes(`$${amount}.00`));
      const slug = method === "pnl" ? "profit-and-loss" : file;
      const title = balance ? "Balance sheet" : method === "pnl" ? "Profit & loss" : "Cash flow";
      const { filename, rows } = await exportCsv();
      assert.equal(filename, `test-co-${slug}-${dateFor(month)}.csv`);
      assert.equal(rows[0], `${title},${balance ? `As of ${month.asOf}` : month.label},Test Co`);
      assert.deepEqual(rows.filter((row) => row.includes(",Sample ")), [`${section},Sample ${month.period},${amount}`]);
      if (balance) {
        assert.deepEqual(rows.slice(1), [
          "", "Section,Code,Account,Balance",
          `Assets,1100,Sample ${month.period},${amount}`,
          `,,Total assets,${amount}`,
          ",,Total liabilities,0",
          `Equity,3000,Capital,${amount}`,
          `,,Total equity,${amount}`,
          `,,Total liabilities & equity,${amount}`,
        ]);
      }
    }

    await reply(await select(apr), apr, 300);
    await checkReport(apr, 300);
    await reply(await select(mar), mar, 310);
    await checkReport(mar, 310);
    const late = await refresh(mar);
    await checkReport(mar, 310);

    const skipped = await select(apr);
    const selected = await select(feb);
    await reply(late, mar, 999);
    assert.equal(host.textContent, "Loading…");
    await fail(selected);
    assert.match(host.textContent, /Statement unavailable/);
    assert.doesNotMatch(host.textContent, /Sample |\$|Export CSV/);

    await act(async () => click("Try again"));
    assert.notEqual(request, selected);
    assert.equal(request.date, dateFor(feb));
    assert.equal(host.textContent, "Loading…");
    await reply(request, feb, 290);
    await checkReport(feb, 290);
    await reply(skipped, apr, 300);
    await checkReport(feb, 290);

    await fail(await refresh(feb));
    await checkReport(feb, 290);
    await reply(await refresh(feb), feb, 295);
    await checkReport(feb, 295);
    if (method !== "cashFlow") {
      await act(async () => click("View transactions"));
      assert.ok(host.textContent.includes("Ledger 1100 Sample 2024-02 2024-02 February 2024"));
    }

    if (balance) {
      await t.test("client CSV includes prior totals and negative earnings to the cent", async () => {
        const req = await select(apr);
        await act(async () => req.resolve({
          as_of: apr.asOf, balanced: true,
          assets: [
            { code: "1000", name: "Cash", amount: 80.1, prior: 0.1 },
            { code: "1100", name: "Receivables", amount: 40.2, prior: 0.2 },
          ],
          liabilities: [{ code: "2000", name: "Payable", amount: 30.1, prior: 30.35 }],
          equity: [
            { code: "3000", name: "Capital", amount: 100, prior: 20.02 },
            { code: "3900", name: "Current year earnings", amount: -9.8, prior: -50.07 },
          ],
          total_assets: 120.3, total_liabilities: 30.1, total_equity: 90.2,
        }));
        assert.ok(host.textContent.includes("Total equity$90.20-$30.05"));
        assert.ok(host.textContent.includes("Total liabilities & equity$120.30$0.30"));
        assert.deepEqual(await exportCsv(), {
          filename: "test-co-balance-sheet-2024-04-30.csv",
          rows: [
            "Balance sheet,As of 2024-04-30,Test Co", "", "Section,Code,Account,Balance,Prior",
            "Assets,1000,Cash,80.1,0.1",
            "Assets,1100,Receivables,40.2,0.2",
            ",,Total assets,120.3,0.3",
            "Liabilities,2000,Payable,30.1,30.35",
            ",,Total liabilities,30.1,30.35",
            "Equity,3000,Capital,100,20.02",
            "Equity,3900,Current year earnings,-9.8,-50.07",
            ",,Total equity,90.2,-30.05",
            ",,Total liabilities & equity,120.3,0.3",
          ],
        });
      });
      await t.test("a zero prior on earnings gives empty sections zero prior totals", async () => {
        const req = await select(mar);
        await act(async () => req.resolve({
          as_of: mar.asOf, balanced: true, assets: [], liabilities: [],
          equity: [{ code: "3900", name: "Current year earnings", amount: 0, prior: 0 }],
          total_assets: 0, total_liabilities: 0, total_equity: 0,
        }));
        assert.deepEqual((await exportCsv()).rows.slice(2), [
          "Section,Code,Account,Balance,Prior",
          ",,Total assets,0,0",
          ",,Total liabilities,0,0",
          "Equity,3900,Current year earnings,0,0",
          ",,Total equity,0,0",
          ",,Total liabilities & equity,0,0",
        ]);
      });
      await t.test("the balance sheet, CSV and prefill follow the portal day until month-end", async () => {
        const nov14 = { period: "2026-11", label: "November 2026", asOf: "2026-11-14", date: "Nov 14, 2026" };
        const nov15 = { ...nov14, asOf: "2026-11-15", date: "Nov 15, 2026" };
        const nov30 = { ...nov14, asOf: "2026-11-30", date: "Nov 30, 2026" };
        function checkPrefill(when) {
          assert.equal(page.header.buttons[0].textContent, `Explain my balance sheet ${when} in plain English.`);
        }

        await reply(await select(nov14), nov14, 114);
        await checkReport(nov14, 114);
        checkPrefill("as of Nov 14, 2026");
        const late = await refresh(nov14);
        await checkReport(nov14, 114);

        page.meta.today = nov15.asOf;
        await reply(await select(nov15), nov15, 115);
        await reply(late, nov14, 999);
        await checkReport(nov15, 115);
        checkPrefill("as of Nov 15, 2026");

        // Without a period list, omit as_of and use the server's default date.
        await reply(await select(), nov15, 116);
        await checkReport(nov15, 116);
        checkPrefill("as of Nov 15, 2026");

        await reply(await select(feb), feb, 229);
        await checkReport(feb, 229);
        checkPrefill("at the end of February 2024");

        page.meta.today = nov30.asOf;
        await reply(await select(nov30), nov30, 130);
        await checkReport(nov30, 130);
        checkPrefill("at the end of November 2026");
      });
    }
  });
}
