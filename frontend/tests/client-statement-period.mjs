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
  capture = new EventTarget();
  addEventListener(type, listener, options) {
    if (options === true || options?.capture) this.capture.addEventListener(type, listener);
    else super.addEventListener(type, listener, options);
  }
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
    "@/lib/api": { clientApi, getSession: () => page }, "@/components/providers/portal": { useLive() {}, usePortal: () => page },
    get "@/lib/balance-sheet-csv"() { return load("lib/balance-sheet-csv.ts"); },
    "@/components/fx": { Reveal: content, RevealGroup: content, Figure: ({ value }) => `$${value}` },
    "./ledger-drawer": {
      LedgerDrawer: ({ target, period, periodLabel }) => target && `Ledger ${target.code} ${target.name} ${period} ${periodLabel}`,
    },
    "lucide-react": {
      Download: empty, ArrowRight: empty, Check: empty, AlertTriangle: empty, RefreshCw: empty,
      CircleCheck: empty, CircleAlert: empty, X: empty, Send: empty, Eye: empty, ListChecks: empty,
    },
    "next/link": content, "./spinner": { Spinner: empty }, "./tone": {}, "./bots": {}, "@/lib/bots": {},
  };
  function load(fileName, resolve = (id) => imports[id] ?? require(id), tabWindow = window) {
    const source = readFileSync(new URL(`../src/${fileName}`, import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    const exports = {};
    compileFunction(outputText, ["require", "exports", "window"], { filename: fileName })(resolve, exports, tabWindow);
    return exports;
  }
  imports["@/lib/format"] = imports["@/lib/utils"] = load("lib/format.ts");
  imports["./shared"] = load("components/domain/shared.tsx");
  imports["@/components/domain"] = load("components/domain/reports.tsx");
  imports["./button"] = load("components/ui/button.tsx");
  imports["@/components/ui"] = { ...imports["./button"], ...load("components/ui/feedback.tsx"), Card: content, Spinner: empty };
  if (!clientApi) {
    page.api = imports["@/lib/api"] = load("lib/api.ts");
    // A second module instance shares storage, but dispatches local notifications only in its own window.
    page.otherTab = () => load("lib/api.ts", undefined, Object.assign(new EventTarget(), { localStorage: window.localStorage }));
    clientApi = page.api.clientApi;
  }
  if (page?.getSession || page?.api) {
    // Keep a stable snapshot for the isolated Finances fixture that supplies its own sessions.
    const { getSession } = page;
    let snapshot;
    if (getSession) Object.assign(imports["@/lib/api"], {
      sameOwner: load("lib/api.ts").sameOwner,
      getSessionSnapshot() {
        const session = getSession();
        if (snapshot?.session !== session) snapshot = { session, loginId: session.client.id };
        return snapshot;
      },
      getSession, ensureSession: getSession, publicApi: { me: getSession, meta: () => page.meta }, subscribe() {},
    });
    imports["next/navigation"] = { usePathname: () => page.documents ? "/client/documents" : "/client/finances" };
    imports["@/lib/theme"] = { ThemeScope: content, useSystemAppearance: empty, useTheme: empty };
    imports["@/components/shell/Logo"] = { Logo: empty };
    imports["@/components/shell/title"] = { PageTitleProvider: content, routeTitle: empty };
    imports["@/components/ui"].TableScrollHints = empty;
    imports["@/components/providers/portal"] = load("components/providers/portal.tsx");
  }
  imports["@/lib/hooks"] = load("lib/hooks.ts");
  function loadDocuments() {
    // Exercise real rows, drawer state and detail requests. Render only the drawer's heading in memory.
    Object.assign(imports["@/components/ui"], {
      Disclosure: content, PageHeader: empty, Input: empty, Select: content, Tabs: empty,
      Table: content, THead: content, TBody: content, Tr: content, Td: content, Th: content,
      Drawer: ({ open, title, subtitle }) => open && createElement("div", null, "Drawer ", title, subtitle),
    });
    Object.assign(imports["@/components/fx"], { Section: content, LiveDot: empty });
    Object.assign(imports["lucide-react"], { File: empty, FileText: empty, ExternalLink: empty, FolderOpen: empty, Search: empty });
    imports["@/components/shell"] = { AskGrokButton: empty };
    imports["./DocumentFacts"] = { DocStatusChip: empty };
    imports["./helpers"] = load("components/client/documents/helpers.ts");
    const documents = {
      helpers: imports["./helpers"], useHash: load("components/client/documents/useHash.ts"),
      SampleInvoices: load("components/client/documents/SampleInvoices.tsx"),
      DocumentDrawer: load("components/client/documents/DocumentDrawer.tsx"),
      DocumentsTable: load("components/client/documents/DocumentsTable.tsx"),
      UploadArea: { UploadArea: empty }, PipelineLegend: { PipelineLegend: empty },
    };
    return load("app/client/documents/page.tsx", (id) =>
      documents[id.replace("@/components/client/documents/", "")] ?? imports[id] ?? require(id)
    ).default;
  }
  imports["./parts"] = load("components/client/finances/parts.tsx");
  imports["./export"] = load("components/client/finances/export.ts");
  const tab = load(`components/client/finances/${file}-tab.tsx`);
  if (!page) return tab[name];

  const pageImports = {
    [`@/components/client/finances/${file}-tab`]: tab,
    "@/components/client/finances/parts": imports["./parts"],
    "@/components/client/finances/use-hash-tab": load("components/client/finances/use-hash-tab.ts"),
    "@/components/ui": {
      PageHeader: ({ actions }) => createPortal(actions, page.header),
      Select: content,
      Tabs: ({ value }) => createPortal(`Tab: ${value}`, page.header),
    },
    "@/components/domain": { statusInfo: () => ({ label: "Open" }) },
    "@/components/shell": { AskGrokButton: ({ prefill }) => createElement("button", null, prefill) },
    "lucide-react": { CalendarDays: empty },
  };
  if (!clientApi.periods) pageImports["@/lib/hooks"] = { useApi: () => ({ data: page.periods }) };
  const Page = page.documents ? loadDocuments() : load("app/client/finances/page.tsx", (id) =>
    pageImports[id] ?? imports[id] ?? (id.startsWith("@/components/client/finances/") ? {} : require(id))
  ).default;
  if (!page.getSession && !page.api) return Page;
  const { PortalProvider, usePortal } = imports["@/components/providers/portal"];
  function Identity() {
    const { client } = usePortal();
    return createPortal(client?.name, page.header);
  }
  let Shell = content;
  if (page.shell) {
    // Keep ClientShell's To-do and activity hooks mounted. Stub only the surrounding controls.
    const shellImports = {
      "motion/react": { MotionConfig: content }, "./nav": { CLIENT_DESTINATIONS: [] },
      "./Logo": { Logo: empty }, "./GrokAssistant": { GrokAssistant: empty }, "./DemoModeSwitch": {},
      "./parts": {
        useScrollReset: empty, DateChip: empty, AskGrokToggle: empty, UserMenu: empty,
        NotificationsBell: ({ items }) => items?.map((item) => item.title).join(" "),
      },
    };
    Shell = load("components/shell/ClientShell.tsx", (id) => shellImports[id] ?? imports[id] ?? require(id)).ClientShell;
  }
  return function PortalPage() {
    return createElement(PortalProvider, { portal: "client" }, createElement(Identity), createElement(Shell, null, createElement(Page)));
  };
}

const feb = { period: "2024-02", label: "February 2024", asOf: "2024-02-29", date: "Feb 29, 2024" };
const mar = { period: "2024-03", label: "March 2024", asOf: "2024-03-31", date: "Mar 31, 2024" };
const apr = { period: "2024-04", label: "April 2024", asOf: "2024-04-30", date: "Apr 30, 2024" };

function sample(method, { period, label, asOf }, amount, name = `Sample ${period}`) {
  const line = { code: "1100", name, amount, prior: null };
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

function mount(t, file) {
  let download;
  const polls = new Set();
  const timers = new Map();
  const link = { click() { download = { filename: this.download, blob: resolveObjectURL(this.href) }; }, remove() {} };
  globalThis.document = Object.assign(new EventTarget(), {
    createElement(tag) { return tag === "a" ? link : new Element(tag, this); },
    createTextNode: (nodeValue) => ({ nodeType: 3, nodeValue }),
    body: { appendChild() {} },
  });
  globalThis.window = Object.assign(new EventTarget(), {
    HTMLIFrameElement: class {}, location: { hash: `#${file}` },
    setInterval(fn) { polls.add(fn); return fn; }, clearInterval(fn) { polls.delete(fn); },
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; }, clearTimeout(fn) { timers.delete(fn); },
  });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  const header = document.createElement("header");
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
    const event = new Event("click", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "target", { value: button });
    // Node's EventTarget lacks DOM propagation. Run React's capture listener before bubbling.
    host.capture.dispatchEvent(event);
    if (!event.cancelBubble) host.dispatchEvent(event);
  }
  async function exportCsv() {
    download = undefined;
    if (host.textContent.includes("Export CSV")) click("Export CSV");
    if (!download) return;
    return { filename: download.filename, rows: (await download.blob.text()).split("\n") };
  }
  return {
    root, host, header, click, exportCsv,
    poll() { for (const fn of polls) fn(); },
    flushTimers(ms = Infinity) {
      for (const [fn, delay] of [...timers]) {
        if (!timers.has(fn)) continue;
        if (delay > ms) timers.set(fn, delay - ms);
        else { timers.delete(fn); fn(); }
      }
    },
  };
}

for (const [file, name, method, section] of [
  ["pnl", "PnlTab", "pnl", "Revenue,1100"],
  ["balance-sheet", "BalanceSheetTab", "balanceSheet", "Assets,1100"],
  ["cash-flow", "CashFlowTab", "cashFlow", "Cash in"],
]) {
  test(`${name} shows and exports only the selected period`, async (t) => {
    let request;
    const { root, host, header, click, exportCsv, poll } = mount(t, file);
    const balance = method === "balanceSheet";
    const page = balance ? {
      header, client: { id: "test", name: "Test Co" }, user: { client_id: "test" },
      meta: { period: "2026-11", today: "2026-11-14" },
    } : null;
    const Tab = loadTab(file, name, {
      [method](date) {
        request = { date, ...Promise.withResolvers() };
        return request.promise;
      },
    }, page);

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

test("a stored session change drops the previous client's periods, P&L, drill-down and CSV immediately", async (t) => {
  const { root, host, header, click, exportCsv, poll, flushTimers } = mount(t, "pnl");
  const session = (id, name) => ({ token: id, user: { name: `Owner ${id}`, client_id: id }, client: { id, name } });
  let stored = session("a", "Alpha Co");
  const requests = {};
  const defer = (method) => (period) => {
    requests[method] = { client: stored.client.id, period, ...Promise.withResolvers() };
    return requests[method].promise;
  };
  const Page = loadTab("pnl", "PnlTab", { periods: defer("periods"), pnl: defer("pnl") }, {
    header, getSession: () => stored, meta: { period: apr.period, today: apr.asOf },
  });
  const commits = [];
  const onRender = () => commits.push({ text: host.textContent, header: header.textContent, periods: requests.periods });
  const reply = (req, data) => act(async () => req.resolve(data));
  const fail = (req) => act(async () => req.reject(new Error(`Unavailable for ${req.client}`)));
  async function checkReport(name, slug, account, amount) {
    assert.ok(host.textContent.includes(account));
    assert.ok(host.textContent.includes(`$${amount}.00`));
    const { filename, rows } = await exportCsv();
    assert.equal(filename, `${slug}-profit-and-loss-2024-04.csv`);
    assert.equal(rows[0], `Profit & loss,April 2024,${name}`);
    assert.deepEqual(rows.filter((row) => row.startsWith("Revenue,")), [`Revenue,1100,${account},${amount}`]);
    assert.equal(rows.at(-1), `,,Net income,${amount}`);
  }

  await act(async () => root.render(createElement(Profiler, { id: "finances", onRender }, createElement(Page))));
  await reply(requests.periods, [apr, mar]);
  assert.equal(requests.pnl.period, apr.period);
  await reply(requests.pnl, sample("pnl", apr, 111, "A sales"));
  await checkReport("Alpha Co", "alpha-co", "A sales", 111);
  await act(async () => click("View transactions"));
  assert.match(host.textContent, /Ledger 1100 A sales/);
  assert.match(header.textContent, /March 2024/);

  // Leave A's refresh in flight while another tab signs in as B for the same month.
  const original = requests.pnl;
  await act(async () => poll());
  assert.notEqual(requests.pnl, original);
  const late = { ...requests };
  commits.length = 0;
  stored = session("b", "Beta Co");
  await act(async () => window.dispatchEvent(new Event("storage")));
  assert.equal(commits[0].periods, late.periods); // before the new request effect
  assert.equal(await exportCsv(), undefined);
  for (const { text, header } of commits) {
    assert.doesNotMatch(text, /A sales|111|Ledger|Export CSV/);
    assert.doesNotMatch(header, /March 2024/);
    assert.match(header, /Loading periods/);
    assert.match(header, /Tab: pnl/);
  }
  await act(async () => flushTimers());
  assert.equal(requests.periods.client, "b");
  assert.equal(requests.pnl, late.pnl);
  await reply(requests.periods, [apr, feb]);
  assert.match(header.textContent, /February 2024/);
  assert.equal(window.location.hash, "#pnl");
  assert.equal(requests.pnl.client, "b");
  assert.equal(requests.pnl.period, apr.period);
  await reply(late.pnl, sample("pnl", apr, 999, "Late A sales"));
  assert.match(host.textContent, /Loading…/);
  assert.doesNotMatch(host.textContent, /sales|Ledger|Export CSV/);

  const failed = requests.pnl;
  await fail(failed);
  assert.match(host.textContent, /Unavailable for b/);
  assert.doesNotMatch(host.textContent, /sales|Ledger|Export CSV/);
  await act(async () => click("Try again"));
  assert.notEqual(requests.pnl, failed);
  assert.equal(requests.pnl.client, "b");
  assert.equal(requests.pnl.period, apr.period);
  assert.doesNotMatch(host.textContent, /Unavailable|sales|Ledger|Export CSV/);
  const retried = requests.pnl;
  await reply(retried, sample("pnl", apr, 222, "B sales"));
  await fail(late.periods);
  assert.match(header.textContent, /February 2024/);
  assert.doesNotMatch(host.textContent, /A sales|Ledger|Unavailable/);
  await checkReport("Beta Co", "beta-co", "B sales", 222);

  // A new session for the same client can rename it without losing the valid report.
  stored = { ...session("b", "Beta Studio"), token: "renewed" };
  await act(async () => window.dispatchEvent(new Event("focus")));
  await act(async () => flushTimers());
  assert.notEqual(requests.pnl, retried);
  await checkReport("Beta Studio", "beta-studio", "B sales", 222);
  await fail(requests.pnl);
  await checkReport("Beta Studio", "beta-studio", "B sales", 222);
});

function owner(id, name, token = id) {
  return { token, user: { id: `owner-${id}`, role: "client", client_id: id, name: `Owner ${id}` }, client: { id, name } };
}
const larch = owner("l", "Larch");
const cedar = owner("c", "Cedar");
const birch = owner("b", "Birch Labs");

function report(session) {
  const amount = session.client.id === "b" ? 742.39 : 168.98;
  return { ...sample("pnl", apr, amount, `${session.client.name} sales`), client_id: session.client.id };
}

function mockPortal(t, initial, options) {
  const view = mount(t, options?.documents ? "" : "pnl");
  const streams = [];
  const original = globalThis.EventSource;
  globalThis.EventSource = class {
    constructor(url) {
      this.token = new URL(url).searchParams.get("token");
      streams.push(this);
      if (options?.revision) queueMicrotask(() => this.emit(options.revision));
    }
    emit(lastEventId, topics = ["finance"]) {
      if (!this.closed) this.onmessage({ lastEventId, data: JSON.stringify({ type: "data.changed", topics }) });
    }
    close() { this.closed = true; }
  };
  t.after(() => { globalThis.EventSource = original; });
  const storage = new Map();
  const writes = [];
  window.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem(key, value) {
      storage.set(key, value);
      const { token, user, client } = JSON.parse(value);
      writes.push({ token, user, client });
    },
    removeItem(key) { storage.delete(key); },
  };
  const pending = [];
  const requests = [];
  t.mock.method(globalThis, "fetch", (url, { method, headers, body }) => {
    const path = new URL(url).pathname;
    requests.push(`${method} ${path}`);
    if (path === "/api/meta") return Promise.resolve(Response.json({ period: apr.period, today: apr.asOf }));
    const { promise, resolve } = Promise.withResolvers();
    pending.push({
      path, token: headers.Authorization?.slice(7), body: body && JSON.parse(body),
      reply: (data, status = 200) => act(async () => resolve(Response.json(data, { status }))),
    });
    return promise;
  });
  function take(path) {
    const index = pending.findIndex((req) => req.path.endsWith("/" + path));
    assert.notEqual(index, -1, `Expected ${path}, pending: ${pending.map((req) => req.path)}`);
    return pending.splice(index, 1)[0];
  }
  const page = { header: view.header, ...options };
  const Page = loadTab("pnl", "PnlTab", null, page);
  const { api } = page;
  if (initial) api.setSession("client", initial);
  let second;
  const otherTab = () => second ??= page.otherTab();
  const loginId = () => JSON.parse(window.localStorage.getItem("arbor.session.client"))?.loginId;

  async function start() {
    const tree = createElement(Page);
    await act(async () => view.root.render(options?.onRender
      ? createElement(Profiler, { id: "portal", onRender: options.onRender }, tree)
      : tree));
    return take(initial ? "auth/me" : "demo-login");
  }
  async function switchTo(session) {
    otherTab().setSession("client", session);
    await act(async () => window.dispatchEvent(new Event("storage")));
    await act(async () => view.flushTimers());
  }
  async function checkBirch() {
    const csv = await view.exportCsv();
    assert.equal(csv?.filename, "birch-labs-profit-and-loss-2024-04.csv");
    assert.equal(csv.rows[0], "Profit & loss,April 2024,Birch Labs");
    assert.equal(csv.rows.at(-1), ",,Net income,742.39");
    assert.ok(csv.rows.includes("Revenue,1100,Birch Labs sales,742.39"));
    assert.match(view.header.textContent, /Birch Labs/);
    assert.match(view.header.textContent, /Tab: pnl/);
    assert.match(view.host.textContent, /Birch Labs sales/);
    assert.doesNotMatch(view.host.textContent, /Larch|Cedar|168\.98/);
  }
  return {
    ...view, api, writes, requests, start, switchTo, checkBirch, take, streams, otherTab, loginId,
    has: (path) => pending.some((r) => r.path.endsWith("/" + path)),
  };
}

for (const previous of [larch, cedar]) {
  test(`a late ${previous.client.name} 401 cannot replace Birch during periods or relabel its CSV`, async (t) => {
    const app = mockPortal(t, previous);
    await (await app.start()).reply(previous);
    await app.take("periods").reply([apr]);
    if (previous === cedar) {
      await app.take("pnl").reply(report(cedar));
      await act(async () => app.poll()); // Cedar's background refresh
      app.take("periods");
    }
    const late = app.take("pnl");
    assert.equal(late.token, previous.token);
    await app.switchTo(birch);
    const periods = app.take("periods");
    assert.equal(periods.token, birch.token);
    assert.equal(await app.exportCsv(), undefined);
    await late.reply({ detail: "Expired" }, 401);
    // If the stale request logs in again, let it finish before Birch's periods.
    if (app.has("demo-login")) {
      await app.take("demo-login").reply(larch);
      await app.take("pnl").reply(report(larch));
    }
    await periods.reply([apr]);
    const pnl = app.take("pnl");
    await pnl.reply(report(pnl.token === birch.token ? birch : larch));
    await app.checkBirch();
    assert.deepEqual(app.api.getSession("client"), birch);
    assert.deepEqual(app.writes, [previous, birch]);
  });
}

test("sign-out while periods load cannot fetch or export the default client's report", async (t) => {
  const app = mockPortal(t, birch);
  await (await app.start()).reply(birch);
  const periods = app.take("periods");
  window.localStorage.removeItem("arbor.session.client"); // before the storage event or the poll
  await periods.reply([apr]);
  if (app.has("demo-login")) await app.take("demo-login").reply(larch);
  if (app.has("pnl")) await app.take("pnl").reply(report(larch));
  assert.equal(await app.exportCsv(), undefined);
  assert.doesNotMatch(app.host.textContent, /sales|168\.98/);
  assert.equal(app.api.getSession("client"), null);
  await app.switchTo(birch);
  await app.take("periods").reply([apr]);
  await app.take("pnl").reply(report(birch));
  await app.checkBirch();
});

test("a queued ClientShell refresh before the storage event cannot sign back in during periods recovery", async (t) => {
  const app = mockPortal(t, null, { shell: true });
  const startup = await app.start();
  assert.deepEqual(startup.body, { role: "client", user_id: null });
  await startup.reply(larch);
  await app.take("auth/me").reply(larch);
  await app.take("todos").reply({ pending: [] });
  await app.take("activity").reply([]);
  await app.take("periods").reply([apr]);
  await app.take("pnl").reply(report(larch));
  assert.match((await app.exportCsv()).filename, /^larch-/);

  // The new shell loads immediately. Queue its next refresh while the periods retry is in flight.
  const selection = app.api.demoLogin("client", birch.user.id);
  await app.take("demo-login").reply(birch);
  await selection;
  await app.take("todos").reply({ pending: [] });
  await app.take("activity").reply([]);
  await app.take("periods").reply({}, 401);
  await app.take("demo-login").reply({ ...birch, token: "renewed" });
  const retry = app.take("periods");
  assert.equal(retry.token, "renewed");
  const todos = t.mock.method(app.api.clientApi, "todos");
  app.streams.at(-1).emit("queued", ["approvals"]);
  window.localStorage.removeItem("arbor.session.client");
  await act(async () => app.flushTimers(250));
  assert.equal(todos.mock.callCount(), 1);
  assert.equal(app.has("demo-login"), false);
  assert.ok(!app.has("todos") && !app.has("activity"));
  await act(async () => window.dispatchEvent(new Event("storage")));
  await retry.reply([apr]);
  await act(async () => app.flushTimers());
  assert.equal(app.api.getSession("client"), null);
  assert.match(app.host.textContent, /You signed out/);
  assert.ok(!app.has("demo-login") && !app.has("pnl"));
  assert.equal(await app.exportCsv(), undefined);
});

test("startup revalidates the new token instead of saving an old /auth/me identity with it", async (t) => {
  const app = mockPortal(t, larch);
  const old = await app.start();
  assert.equal(old.token, larch.token);
  await app.switchTo(birch);
  await old.reply(larch);
  const current = app.has("auth/me") && app.take("auth/me");
  if (current) await current.reply({ ...birch, token: "newly-issued-by-me" });
  await app.take("periods").reply([apr]);
  await app.take("pnl").reply(report(birch));
  await act(async () => { app.poll(); app.poll(); });
  await app.checkBirch();
  assert.equal(current.token, birch.token);
  assert.deepEqual(app.api.getSession("client"), birch);
  assert.deepEqual(app.writes, [larch, birch]);
});

test("a current 401 recovers the same owner once, and rejects the wrong report even on retry", async (t) => {
  const app = mockPortal(t, birch);
  await (await app.start()).reply(birch);
  await app.take("periods").reply([apr]);
  await app.take("pnl").reply({}, 401);
  const login = app.take("demo-login");
  assert.deepEqual(login.body, { role: "client", user_id: birch.user.id });
  const renewed = { ...birch, token: "renewed" };
  await login.reply(renewed);
  const retry = app.take("pnl");
  assert.equal(retry.token, renewed.token);
  await retry.reply(report(larch));
  assert.doesNotMatch(app.host.textContent, /Larch|168\.98|Export CSV/);
  await act(async () => app.click("Try again"));
  const manual = app.take("pnl");
  assert.equal(manual.token, renewed.token);
  await manual.reply(report(birch));
  await app.checkBirch();
  await act(async () => app.poll());
  await app.take("pnl").reply({}, 401);
  await app.take("demo-login").reply({ ...birch, token: "renewed-again" });
  await app.take("pnl").reply({}, 401);
  assert.ok(!app.has("demo-login"));
  await app.checkBirch(); // a failed same-client refresh keeps the valid CSV
});

test("persistent P&L 401s stop after one renewal until a manual retry", async (t) => {
  const app = mockPortal(t, birch, { shell: true });
  await (await app.start()).reply(birch);
  await app.take("todos").reply({ pending: [] });
  await app.take("activity").reply([]);
  const before = app.requests.length;
  await app.take("periods").reply([apr]);
  // Keep rejecting any new P&L requests for six debounce intervals, without a poll or user input.
  for (let tick = 0; tick < 6; tick++) {
    if (app.has("pnl")) {
      await app.take("pnl").reply({}, 401);
      await app.take("demo-login").reply({ ...birch, token: `renewed-${tick}` });
      await app.take("pnl").reply({}, 401);
    }
    await act(async () => app.flushTimers(250));
  }
  const pnl = "GET /api/client/finances/pnl";
  assert.deepEqual(app.requests.slice(before), [pnl, "POST /api/auth/demo-login", pnl]);
  assert.equal(await app.exportCsv(), undefined);
  await act(async () => app.click("Try again"));
  const manual = app.take("pnl");
  assert.equal(manual.token, "renewed-0");
  await manual.reply(report(birch));
  await app.checkBirch();
});

test("a reconnect replay cannot start another P&L recovery, but a new revision can", async (t) => {
  const options = { shell: true, revision: "revision-1" };
  const app = mockPortal(t, birch, options);
  await (await app.start()).reply(birch);
  await app.take("todos").reply({ pending: [] });
  await app.take("activity").reply([]);
  await app.take("periods").reply([apr]);
  const tick = () => act(async () => app.flushTimers(250));
  // Deliver the first revision, then repeat it on every new EventSource, like the hosted stream.
  await tick();
  await app.take("periods").reply([apr]);
  await app.take("activity").reply([]);
  for (let cycle = 1; cycle <= 3; cycle++) {
    if (cycle === 2) await act(async () => app.click("Try again"));
    if (cycle === 3) {
      options.revision = "revision-2";
      app.streams.at(-1).emit(options.revision);
      await tick();
      await app.take("periods").reply([apr]);
      await app.take("activity").reply([]);
    }
    for (let i = 0; i < 24; i++) {
      if (app.has("pnl")) {
        await app.take("pnl").reply({}, 401);
        const renewed = `renewed-${cycle}-${i}`;
        await app.take("demo-login").reply({ ...birch, token: renewed });
        assert.equal(app.streams.at(-1).token, renewed);
        assert.ok(app.streams.at(-2).closed);
        await app.take("pnl").reply({}, 401);
      }
      await tick();
    }
    assert.equal(app.requests.filter((r) => r.endsWith("/demo-login")).length, cycle);
    assert.equal(app.requests.filter((r) => r.endsWith("/pnl")).length, 2 * cycle);
    assert.ok(!app.has("periods") && !app.has("activity"));
  }
  await act(async () => app.click("Try again"));
  await app.take("pnl").reply(report(birch));
  await app.checkBirch();
  for (let i = 0; i < 2; i++) {
    app.streams.at(-1).emit("", ["activity"]);
    await tick();
    await app.take("activity").reply([]);
    assert.ok(!app.has("pnl"));
  }
  const before = app.requests.length;
  await app.switchTo(cedar);
  // The same revision is new to the next login.
  assert.equal(app.streams.at(-1).token, cedar.token);
  assert.equal(app.requests.slice(before).filter((r) => r.endsWith("/activity")).length, 2);
});

const invoice = (id, session) => ({
  id, filename: `${id}.pdf`, client_id: session.client.id, kind: "invoice", status: "received",
});

for (const renewal of [true, false]) {
  test(`switching owners clears the rows, drawer and activity before ${renewal ? "renewal" : "setup changes"}`, async (t) => {
    const commits = [];
    const app = mockPortal(t, larch, {
      shell: true, documents: true, onRender: () => commits.push(app.host.textContent),
    });
    await (await app.start()).reply(larch);
    await app.take("todos").reply({ pending: [] });
    await app.take("activity").reply([{ title: "Old activity $311.09" }]);
    await app.take("workflows").reply([]);
    await app.take("samples").reply([{ id: "S1", title: "Old sample", amount: 45 }]);
    await app.take("documents").reply([invoice("old-row", larch)]);
    await act(async () => app.click("old-row.pdf"));
    const detail = app.take("documents/old-row");
    assert.match(app.host.textContent, /Drawer old-row.pdf/);
    assert.match(app.host.textContent, /Old activity/);
    commits.length = 0;
    await app.switchTo(birch);
    await detail.reply({}, 403);
    const docs = app.take("documents");
    const activity = app.take("activity");
    assert.equal(docs.token, birch.token);
    assert.equal(activity.token, birch.token);
    const todos = app.take("todos");
    await app.take("workflows").reply([]);
    await app.take("samples").reply([{ id: "S1", title: "Sample", amount: 45 }]);
    if (renewal) {
      await todos.reply({}, 401);
      await app.take("demo-login").reply({ ...birch, token: "renewed" });
      await app.take("todos").reply({ pending: [] });
    } else {
      await todos.reply({ pending: [] });
      await app.switchTo({ ...birch, client: { ...birch.client, setup: [{ key: "intro", done: true }] } });
    }
    const before = app.requests.length;
    await docs.reply([invoice("interrupted", birch)]);
    await activity.reply([{ title: "Interrupted activity" }]);
    await act(async () => app.flushTimers(6000));
    for (const text of commits) {
      assert.doesNotMatch(text, /old-row|Drawer|Old activity|Old sample|311\.09|interrupted/i);
    }
    assert.deepEqual(app.requests.slice(before), ["GET /api/client/documents", "GET /api/client/activity"]);
    const rows = app.take("documents");
    const recent = app.take("activity");
    assert.equal(rows.token, renewal ? "renewed" : birch.token);
    assert.equal(recent.token, rows.token);
    await rows.reply([invoice("new-row", birch)]);
    await recent.reply([{ title: "New activity" }]);
    assert.match(app.host.textContent, /new-row.pdf/);
    assert.match(app.host.textContent, /New activity/);
    await act(async () => app.click("new-row.pdf"));
    assert.match(app.host.textContent, /Drawer new-row.pdf/);
    assert.equal(app.take("documents/new-row").token, rows.token);
    assert.ok(!app.has("documents/old-row"));
  });
}

test("an interrupted read can retry only once, even across two setup changes", async (t) => {
  const app = mockPortal(t, birch);
  const rejected = assert.rejects(app.api.clientApi.activity(), { status: 409 });
  for (const done of [true, false]) {
    const req = app.take("activity");
    await app.switchTo({ ...birch, client: { ...birch.client, setup: [{ key: "intro", done }] } });
    await req.reply([]);
  }
  await rejected;
  assert.equal(app.requests.length, 2);
});

test("a late 401 uses another tab's renewal once and keeps the original write receipt", async (t) => {
  const app = mockPortal(t, birch);
  const id = app.loginId();
  const receipt = app.api.clientApi.uploadSample("S1");
  const activity = app.api.clientApi.activity();
  const other = app.otherTab();
  const home = other.clientApi.home();
  await app.take("home").reply({}, 401);
  await app.take("demo-login").reply({ ...birch, token: "renewed" });
  assert.equal(app.loginId(), id);
  await app.take("home").reply({});
  await home;
  await app.take("activity").reply({}, 401);
  const retry = app.take("activity");
  assert.equal(retry.token, "renewed");
  await retry.reply([]);
  assert.deepEqual(await activity, []);
  await app.take("documents/sample").reply({ document: invoice("accepted", birch) });
  assert.equal((await receipt).document.id, "accepted");
  assert.equal(app.requests.filter((r) => r.endsWith("/demo-login")).length, 1);
  assert.equal(app.requests.filter((r) => r.endsWith("/documents/sample")).length, 1);
});

test("startup gives a legacy session a shared login ID that survives a setup edit and renewal", async (t) => {
  const app = mockPortal(t, birch);
  window.localStorage.setItem("arbor.session.client", JSON.stringify(birch));
  const me = await app.start();
  const loginId = app.loginId();
  assert.ok(loginId);
  assert.equal(app.otherTab().getSessionSnapshot("client").loginId, loginId);
  await me.reply(birch);
  const periods = app.take("periods");
  const updated = { ...birch, client: { ...birch.client, setup: [{ key: "intro", done: true }] } };
  await app.switchTo(updated);
  await periods.reply({}, 401);
  await app.take("demo-login").reply({ ...updated, token: "renewed" });
  assert.equal(app.loginId(), loginId);
  const retry = app.take("periods");
  assert.equal(retry.token, "renewed");
  await retry.reply([apr]);
  await app.take("pnl").reply(report(birch));
  await app.checkBirch();
});

test("a client write that returns 401 is never replayed", async (t) => {
  const app = mockPortal(t, birch);
  const rejected = assert.rejects(app.api.clientApi.uploadSample("S1"), { status: 401 });
  await app.take("documents/sample").reply({}, 401);
  if (app.has("demo-login")) await app.take("demo-login").reply({ ...birch, token: "renewed" });
  assert.deepEqual(app.requests, ["POST /api/client/documents/sample"]);
  await rejected;
});

for (const change of ["sign-out", "switch away", "explicit sign-in"]) {
  test(`another tab's ${change} invalidates a receipt even when only the final login is observed`, async (t) => {
    const app = mockPortal(t, birch, { shell: true, documents: true });
    await (await app.start()).reply(birch);
    await app.take("documents").reply([]);
    await app.take("samples").reply([{ id: "S1", title: "Paper invoice", amount: 45 }]);
    await act(async () => app.click("Send this invoice"));
    const post = app.take("documents/sample");
    const other = app.otherTab();
    const previousLogin = app.loginId();
    assert.ok(previousLogin);
    async function signIn(session) {
      const login = other.demoLogin("client", session.user.id);
      await app.take("demo-login").reply(session);
      await login;
    }
    if (change === "sign-out") other.clearSession("client");
    if (change === "switch away") await signIn(cedar);
    // Even an identical token and profile can belong to a fresh explicit sign-in.
    await signIn(change === "explicit sign-in" ? birch : { ...birch, token: "new-sign-in" });
    if (change !== "sign-out") await act(async () => window.dispatchEvent(new Event("storage")));
    await post.reply({ document: invoice("stale-receipt", birch) });
    await act(async () => window.dispatchEvent(new Event("storage")));
    assert.doesNotMatch(app.host.textContent, /Sent to Document Intelligence Bot|stale-receipt/);
    assert.ok(!app.has("documents/stale-receipt"));
    assert.notEqual(app.loginId(), previousLogin);
    assert.equal(app.requests.filter((r) => r.endsWith("/documents/sample")).length, 1);
  });
}

for (const renewal of [true, false]) {
  const change = renewal ? "activity renews the session" : "only client.setup changes";
  test(`Documents keeps the sample invoice receipt when ${change}`, async (t) => {
    const app = mockPortal(t, birch, { shell: true, documents: true });
    const initialLogin = app.loginId();
    assert.ok(initialLogin);
    await (await app.start()).reply(birch);
    await app.take("todos").reply({ pending: [] });
    await app.take("documents").reply([]);
    await app.take("workflows").reply([]);
    await app.take("samples").reply([{ id: "S1", title: "Paper invoice", amount: 45 }]);
    await act(async () => app.click("Send this invoice"));
    const post = app.take("documents/sample");
    assert.deepEqual(post.body, { sample_id: "S1" });
    assert.equal(post.token, birch.token);
    if (renewal) {
      await app.take("activity").reply({}, 401);
      await app.take("demo-login").reply({ ...birch, token: "renewed" });
      const retry = app.take("activity");
      assert.equal(retry.token, "renewed");
      await retry.reply([]);
    } else {
      await app.take("activity").reply([]);
      await app.switchTo({ ...birch, client: { ...birch.client, setup: [{ key: "intro", done: true }] } });
    }
    assert.equal(app.loginId(), initialLogin);
    const doc = { ...invoice("receipt-17", birch), sample_id: "S1" };
    await post.reply({ document: doc, workflow: { id: "flow-17" } });
    assert.doesNotMatch(app.host.textContent, /Could not send the sample|Please try again/);
    assert.match(app.host.textContent, /Sent to Document Intelligence Bot/);
    assert.match(app.host.textContent, /receipt-17/);
    assert.equal(app.take("documents/receipt-17").token, renewal ? "renewed" : birch.token);
    await app.take("documents").reply([doc]);
    await act(async () => app.flushTimers(1000));
    assert.match(app.host.textContent, /Send again/);
    assert.equal(app.requests.filter((r) => r === "POST /api/client/documents/sample").length, 1);
  });
}

for (const [change, replacement, returnToBirch] of [
  ["logout", null],
  ["a client switch", cedar],
  ["a different user at Birch", { ...birch, user: { ...birch.user, id: "other-owner" } }],
  ["logout and a new sign-in", null, true],
  ["a switch away and back", cedar, true],
]) {
  test(`a late sample receipt is rejected after ${change}`, async (t) => {
    const app = mockPortal(t, birch);
    await (await app.start()).reply(birch);
    const rejected = assert.rejects(app.api.clientApi.uploadSample("S1"), { status: 409 });
    if (replacement) await app.switchTo(replacement);
    else await act(async () => app.api.clearSession("client"));
    if (returnToBirch) await app.switchTo({ ...birch, token: "new-sign-in" });
    await app.take("documents/sample").reply({ document: { id: "late" } });
    await rejected;
    assert.ok(!app.has("documents/sample"));
  });
}

test("a login that falls back to another demo client cannot retry a Birch request", async (t) => {
  const app = mockPortal(t, birch);
  await (await app.start()).reply(birch);
  const periods = app.take("periods");
  const other = app.api.clientApi.home();
  await app.take("home").reply({}, 401);
  const rejected = assert.rejects(other);
  await app.take("demo-login").reply(larch);
  await rejected;
  assert.ok(!app.has("home"));
  assert.deepEqual(app.api.getSession("client"), birch);
  await periods.reply([apr]);
  await app.take("pnl").reply(report(birch));
  await app.checkBirch();
});

for (const replacement of [cedar, null]) {
  test(`a delayed recovery cannot overwrite ${replacement ? "a switch" : "sign-out"} or issue a retry`, async (t) => {
    const app = mockPortal(t, birch);
    const rejected = assert.rejects(app.api.clientApi.pnl(apr.period));
    await app.take("pnl").reply({}, 401);
    const login = app.take("demo-login");
    if (replacement) app.api.setSession("client", replacement);
    else app.api.clearSession("client");
    await login.reply({ ...birch, token: "too-late" });
    await rejected;
    assert.deepEqual(app.api.getSession("client"), replacement);
    assert.ok(!app.has("pnl"));
  });
}

test("a switched session rejects a successful but superseded retry", async (t) => {
  const app = mockPortal(t, birch);
  const rejected = assert.rejects(app.api.clientApi.pnl(apr.period));
  await app.take("pnl").reply({}, 401);
  await app.take("demo-login").reply({ ...birch, token: "renewed" });
  const retry = app.take("pnl");
  assert.equal(retry.token, "renewed");
  app.api.setSession("client", cedar);
  await retry.reply(report(birch));
  await rejected;
  assert.deepEqual(app.api.getSession("client"), cedar);
});

test("normal default and selected logins remain separate by portal and the latest selection wins", async (t) => {
  const { api, take } = mockPortal(t);
  const client = api.ensureSession("client");
  const first = take("demo-login");
  assert.deepEqual(first.body, { role: "client", user_id: null });
  await first.reply(larch);
  assert.deepEqual(await client, larch);
  assert.deepEqual(await api.ensureSession("client"), larch);
  const stale = assert.rejects(api.demoLogin("client", cedar.user.id));
  const late = take("demo-login");
  const selected = api.demoLogin("client", birch.user.id);
  const current = take("demo-login");
  assert.deepEqual(current.body, { role: "client", user_id: birch.user.id });
  const employee = { token: "staff", user: { id: "staff", role: "employee", client_id: null }, client: null };
  const staff = api.demoLogin("employee");
  const login = take("demo-login");
  assert.deepEqual(login.body, { role: "employee", user_id: null });
  await login.reply(employee);
  assert.deepEqual(await staff, employee);
  await current.reply(birch);
  assert.deepEqual(await selected, birch);
  await late.reply(cedar);
  await stale;
  assert.deepEqual(api.getSession("client"), birch);
  assert.deepEqual(api.getSession("employee"), employee);
});

test("a loaded CSV cannot be clicked for a previous owner before the storage event", async (t) => {
  const app = mockPortal(t, birch);
  await (await app.start()).reply(birch);
  await app.take("periods").reply([apr]);
  await app.take("pnl").reply(report(birch));
  await app.checkBirch();
  window.localStorage.setItem("arbor.session.client", JSON.stringify(cedar));
  await act(async () => assert.equal(await app.exportCsv(), undefined));
  assert.doesNotMatch(app.host.textContent, /Birch Labs sales|Export CSV/);
  assert.match(app.header.textContent, /Cedar/);
});

test("a background refresh before the storage event cannot display a different client's figures", async (t) => {
  const app = mockPortal(t, birch);
  await (await app.start()).reply(birch);
  await app.take("periods").reply([apr]);
  await app.take("pnl").reply(report(birch));
  await act(async () => document.dispatchEvent(new Event("visibilitychange")));
  window.localStorage.setItem("arbor.session.client", JSON.stringify(larch));
  await act(async () => app.flushTimers());
  if (app.has("pnl")) await app.take("pnl").reply(report(larch));
  assert.doesNotMatch(app.host.textContent, /sales|Export CSV/);
  assert.match(app.header.textContent, /Larch/);
});

test("a current owner's simultaneous 401s share one recovery and retry with that owner's token", async (t) => {
  const app = mockPortal(t, birch);
  const periods = app.api.clientApi.periods();
  const pnl = app.api.clientApi.pnl(apr.period);
  await app.take("periods").reply({}, 401);
  await app.take("pnl").reply({}, 401);
  await app.take("demo-login").reply({ ...birch, token: "renewed" });
  assert.ok(!app.has("demo-login"));
  const p = app.take("periods");
  const r = app.take("pnl");
  assert.equal(p.token, "renewed");
  assert.equal(r.token, "renewed");
  await p.reply([apr]);
  await r.reply(report(birch));
  assert.deepEqual(await periods, [apr]);
  assert.deepEqual(await pnl, report(birch));
});

test("a delayed initial login cannot undo a selection in another tab", async (t) => {
  const app = mockPortal(t);
  const login = await app.start();
  await app.switchTo(birch);
  await login.reply(larch);
  const me = app.take("auth/me");
  assert.equal(me.token, birch.token);
  await me.reply(birch);
  await app.take("periods").reply([apr]);
  await app.take("pnl").reply(report(birch));
  await app.checkBirch();
  assert.deepEqual(app.writes, [birch]);
});

test("startup 401 validates the renewed token once and keeps it with the refreshed identity", async (t) => {
  const app = mockPortal(t, birch);
  const initialLogin = app.loginId();
  await (await app.start()).reply({}, 401);
  await app.take("demo-login").reply({ ...birch, token: "renewed" });
  const retry = app.take("auth/me");
  assert.equal(retry.token, "renewed");
  const updated = owner("b", "Birch Studio", "renewed");
  await retry.reply({ ...updated, token: "newly-issued-by-me" });
  assert.equal(app.loginId(), initialLogin);
  assert.deepEqual(app.api.getSession("client"), updated);
  assert.ok(!app.has("auth/me"));
  assert.equal(app.take("periods").token, "renewed");
  assert.match(app.header.textContent, /Birch Studio/);
});

test("all finance reports and invoice or bill rows reject foreign client IDs", async (t) => {
  const { api, take } = mockPortal(t, birch);
  for (const [method, path, foreign] of [
    ["overview", "overview"], ["balanceSheet", "balance-sheet"], ["cashFlow", "cash-flow"],
    ["pnl", "pnl"], ["closePackage", "close"],
    ["ar", "ar", { invoices: [{ client_id: "b" }, { client_id: "l" }] }],
    ["ap", "ap", { bills: [{ client_id: "l" }] }],
  ]) {
    const rejected = assert.rejects(api.clientApi[method](), /different client/);
    const req = take(path);
    assert.equal(req.token, birch.token);
    await req.reply(foreign ?? { client_id: "l" });
    await rejected;
  }
});
