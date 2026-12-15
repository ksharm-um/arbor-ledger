import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { compileFunction } from "node:vm";
import { Children } from "react";
import * as runtime from "react/jsx-runtime";
import ts from "typescript";

const statements = [
  { view: "pnl", method: "pnl", table: "PnLTable", prop: "pnl" },
  { view: "balance_sheet", method: "balanceSheet", table: "BalanceSheetTable", prop: "bs", asOf: true },
  { view: "cash_flow", method: "cashFlow", table: "CashFlowTable", prop: "cf" },
  { view: "trial_balance", method: "trialBalance", table: "TrialBalanceTable", prop: "tb", asOf: true },
];

function sample(view, client, date, amount) {
  const code = String(1000 + amount);
  const name = `Sample ${client} ${date}`;
  const line = { code, name, amount, prior: null };
  const month = { client_id: client, period: date, label: date };
  const day = { client_id: client, as_of: date, balanced: true };
  switch (view) {
    case "pnl":
      return {
        data: {
          ...month, revenue: [line], cogs: [], expenses: [], prior_period: null, prior: null,
          total_revenue: amount, total_cogs: 0, gross_profit: amount, gross_margin: 1, total_expenses: 0, net_income: amount,
        },
        row: `Revenue,${code},${name},${amount},`,
      };
    case "balance_sheet":
      return {
        data: {
          ...day, assets: [line], liabilities: [], equity: [{ ...line, code: "3000", name: "Capital" }],
          total_assets: amount, total_liabilities: 0, total_equity: amount,
        },
        row: `Assets,${code},${name},${amount},`,
      };
    case "cash_flow":
      return {
        data: { ...month, opening_cash: amount, inflows: [line], outflows: [], net_change: amount, closing_cash: 2 * amount },
        row: `Money in,${code},${name},${amount}`,
      };
    case "trial_balance":
      return {
        data: {
          ...day, total_debit: amount, total_credit: amount, rows: [
            { code, name, type: "asset", debit: amount, credit: 0 },
            { code: "3000", name: "Capital", type: "equity", debit: 0, credit: amount },
          ],
        },
        row: `${code},${name},asset,${amount},0`,
      };
  }
}

// Render the tab's own report components, including CardHeader's action slot.
function elements(node) {
  if (!node?.props) return [];
  const { type, props } = node;
  if (typeof type === "function") return elements(type(props));
  return [node, ...Children.toArray([props.children, props.action]).flatMap(elements)];
}

function setup({ view, method }) {
  let request, poll, csv;
  const employeeApi = {
    [method](client, date) {
      request = { client, date, ...Promise.withResolvers() };
      return request.promise;
    },
  };
  const meta = { period: "2026-11", today: "2026-11-14" };
  const portal = { usePortal: () => ({ meta }), useLive() {} };
  const window = { addEventListener() {}, setInterval(fn) { poll = fn; } };
  const link = { click() { csv = resolveObjectURL(this.href).text(); }, remove() {} };
  const document = { addEventListener() {}, createElement: () => link, body: { appendChild() {} } };

  // As in ledger-filter-export.mjs, keep hook state across renders and defer effects.
  let cursor;
  const slots = [], effects = [];
  const slot = (current) => (slots[cursor++] ??= { current });
  const react = {
    useId: () => "financials", useRef: slot, useCallback: (fn) => slot(fn).current,
    useState(initial) {
      const state = slot(initial);
      return [state.current, (next) => { state.current = typeof next === "function" ? next(state.current) : next; }];
    },
    useEffect(fn, deps) {
      const last = slot();
      if (!deps || !last.current || deps.some((dep, i) => !Object.is(dep, last.current[i]))) effects.push(fn);
      last.current = deps;
    },
  };

  function load(fileName, resolve) {
    const source = readFileSync(new URL(`../src/${fileName}`, import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    const exports = {};
    compileFunction(outputText, ["require", "exports", "window", "document"], { filename: fileName })(resolve, exports, window, document);
    return exports;
  }
  const require = createRequire(import.meta.url);
  const bots = load("lib/bots.ts", require);
  const format = load("lib/format.ts", (name) => name === "./bots" ? bots : require(name));
  const imports = {
    react, "react/jsx-runtime": runtime, "@/lib/api": { employeeApi }, "@/components/providers/portal": portal,
    "@/lib/format": format, "@/lib/utils": format,
    get "@/lib/balance-sheet-csv"() { return load("lib/balance-sheet-csv.ts", require); },
    "@/lib/hooks": load("lib/hooks.ts", (name) => name === "react" ? react : portal),
  };
  const components = new Proxy({}, { get: (_, name) => name });
  const { FinancialsTab } = load("components/employee/clients/tabs/FinancialsTab.tsx", (name) => imports[name] ?? components);

  const drills = [];
  const props = {
    view, clientId: "alpha", period: meta.period, periods: ["2026-11", "2026-10"].map((period) => ({ period })),
    onChange(next) { Object.assign(props, next); },
    onDrill(...args) { drills.push(args); },
  };
  return {
    props, meta, drills, format,
    get request() { return request; },
    poll: () => poll(),
    render() {
      cursor = 0;
      const nodes = elements(FinancialsTab(props));
      return (type) => nodes.find((node) => node.type === type)?.props;
    },
    flush() { effects.splice(0).forEach((effect) => effect()); },
    async download(button) {
      csv = undefined;
      button.onClick();
      return { filename: link.download, rows: (await csv).split("\n") };
    },
  };
}

for (const statement of statements) {
  const { view, table, prop, asOf } = statement;
  test(`${view} shows and exports only the selected client and ${asOf ? "as-of date" : "period"}`, async () => {
    const tab = setup(statement);
    const november = asOf ? "2026-11-14" : "2026-11";
    const october = asOf ? "2026-10-31" : "2026-10";

    function commit() {
      const get = tab.render();
      tab.flush();
      return get;
    }
    function checkRequest(date) {
      assert.equal(tab.request.client, tab.props.clientId);
      assert.equal(tab.request.date, date);
    }
    function checkTitle(get, date) {
      const label = asOf ? tab.format.dateLong(date) : tab.format.periodLabel(date);
      assert.ok(get("CardHeader").title.endsWith(label));
    }
    function checkHidden(get) {
      assert.ok(!get("Button"), "Export CSV must be absent for a different request");
      assert.ok(!get("dl") && !get("Money"), "no stale figures");
      assert.ok(!get(table), "no stale rows or account drill-downs");
    }
    function checkLoading(get) {
      checkHidden(get);
      assert.ok(get("LoadingBlock"));
      assert.ok(!get("ErrorState"));
    }
    function change(date) {
      const previous = tab.request;
      const first = tab.render();
      assert.equal(tab.request, previous);
      checkTitle(first, date);
      checkLoading(first); // New selection, before useApi runs its effects.
      tab.flush();
      assert.notEqual(tab.request, previous);
      checkRequest(date);
      checkLoading(commit()); // New request still unresolved.
    }
    async function checkReport(date, amount) {
      const { clientId, period } = tab.props;
      const { data, row } = sample(view, clientId, date, amount);
      const get = commit();
      checkTitle(get, date);
      assert.equal(get("Money").value, amount);
      const report = get(table)[prop];
      assert.deepEqual(report, data);
      if (view === "pnl" || view === "balance_sheet") {
        const line = (report.revenue ?? report.assets)[0];
        get(table).onLineClick(line);
        assert.deepEqual(tab.drills.pop(), [line.code, view === "pnl" ? period : ""]);
      }
      const button = get("Button");
      assert.equal(button.children, "Export CSV");
      assert.ok(!button.disabled);
      const { filename, rows } = await tab.download(button);
      assert.equal(filename, `${view.replaceAll("_", "-")}-${clientId}-${date}.csv`);
      assert.deepEqual(rows.filter((r) => r.includes("Sample ")), [row]);
      if (view === "balance_sheet") {
        assert.deepEqual(rows, [
          `Section,Code,Account,As of ${date},Prior`,
          row,
          `Assets,,Total assets,${amount},`,
          "Liabilities,,Total liabilities,0,",
          `Equity,3000,Capital,${amount},`,
          `Equity,,Total equity,${amount},`,
        ]);
      }
      return get;
    }
    async function reply(date, amount) {
      checkRequest(date);
      tab.request.resolve(sample(view, tab.props.clientId, date, amount).data);
      await tab.request.promise;
      return checkReport(date, amount);
    }

    checkLoading(commit());
    await reply(november, 11);
    const initial = tab.request;
    tab.poll();
    const late = tab.request;
    assert.notEqual(late, initial);
    checkRequest(november);
    const current = await checkReport(november, 11); // Same-key refresh keeps the good data.

    current("Select").onChange({ target: { value: "2026-10" } });
    change(october);
    await reply(october, 10);
    late.resolve(sample(view, "alpha", november, 99).data);
    await late.promise;
    await checkReport(october, 10);

    tab.props.clientId = "beta";
    change(october);
    const failed = tab.request;
    const error = new Error("Unavailable");
    failed.reject(error);
    await assert.rejects(failed.promise, error);
    const failure = commit();
    checkHidden(failure);
    assert.equal(failure("ErrorState").error, error);
    failure("ErrorState").onRetry();
    assert.notEqual(tab.request, failed);
    checkLoading(commit());
    const retried = await reply(october, 20);

    if (asOf) {
      retried("Select").onChange({ target: { value: "2026-11" } });
      change(november);
      await reply(november, 21);
      tab.meta.today = "2026-11-15";
      change("2026-11-15");
      await reply("2026-11-15", 22);
    }
  });
}

async function downloadPnl(tab, pnl) {
  tab.render();
  tab.flush();
  const { client, date } = tab.request;
  tab.request.resolve({ client_id: client, period: date, label: tab.format.periodLabel(date), ...pnl });
  await tab.request.promise;
  return tab.download(tab.render()("Button"));
}

test("employee P&L CSV keeps both gross margin ratios at report precision after gross profit", async () => {
  const tab = setup(statements.find(({ view }) => view === "pnl"));
  const csv = await downloadPnl(tab, {
    revenue: [{ code: "4000", name: "Sales", amount: 70, prior: 30 }],
    cogs: [{ code: "5000", name: "Supplies", amount: 80, prior: 20 }],
    expenses: [{ code: "6000", name: "Rent", amount: 5, prior: 4 }],
    // Dividing gross profit by revenue again would give different digits.
    total_revenue: 70, total_cogs: 80, gross_profit: -10, gross_margin: -0.14285714, total_expenses: 5, net_income: -15,
    prior_period: "2026-10",
    prior: { total_revenue: 30, total_cogs: 20, gross_profit: 10, gross_margin: 0.33333333, total_expenses: 4, net_income: 6 },
  });
  assert.deepEqual(csv, {
    filename: "pnl-alpha-2026-11.csv",
    rows: [
      "Section,Code,Account,November 2026,October 2026",
      "Revenue,4000,Sales,70,30",
      "Revenue,,Total revenue,70,30",
      "Cost of goods sold,5000,Supplies,80,20",
      "Cost of goods sold,,Total COGS,80,20",
      ",,Gross profit,-10,10",
      ",,Gross margin (ratio),-0.14285714,0.33333333",
      "Operating expenses,6000,Rent,5,4",
      "Operating expenses,,Total expenses,5,4",
      ",,Net income,-15,6",
    ],
  });
});

test("employee P&L CSV distinguishes zero margins from a missing prior when the period changes", async () => {
  const tab = setup(statements.find(({ view }) => view === "pnl"));
  const october = { total_revenue: 10, total_cogs: 10, gross_profit: 0, gross_margin: 0, total_expenses: 0, net_income: 0 };
  const november = await downloadPnl(tab, {
    revenue: [{ code: "4000", name: "Sales", amount: 20, prior: 10 }],
    cogs: [{ code: "5000", name: "Supplies", amount: 10, prior: 10 }],
    expenses: [], total_revenue: 20, total_cogs: 10, gross_profit: 10, gross_margin: 0.5, total_expenses: 0, net_income: 10,
    prior_period: "2026-10", prior: october,
  });
  assert.deepEqual(november.rows.filter((row) => row.includes("Gross margin")), [",,Gross margin (ratio),0.5,0"]);

  tab.render()("Select").onChange({ target: { value: "2026-10" } });
  const csv = await downloadPnl(tab, {
    ...october, prior_period: null, prior: null,
    revenue: [{ code: "4000", name: "Sales", amount: 10, prior: null }],
    cogs: [{ code: "5000", name: "Supplies", amount: 10, prior: null }],
    expenses: [],
  });
  assert.equal(csv.filename, "pnl-alpha-2026-10.csv");
  assert.deepEqual(csv.rows.filter((row) => row.includes("Gross margin")), [",,Gross margin (ratio),0,"]);
});

async function downloadBalanceSheet(sheet) {
  const tab = setup(statements.find(({ view }) => view === "balance_sheet"));
  tab.render();
  tab.flush();
  tab.request.resolve({ client_id: tab.request.client, as_of: tab.request.date, balanced: true, ...sheet });
  await tab.request.promise;
  return tab.download(tab.render()("Button"));
}

test("employee CSV totals prior liabilities and equity including earnings", async () => {
  const csv = await downloadBalanceSheet({
    assets: [{ code: "1000", name: "Cash", amount: 0.3, prior: 95.24 }],
    liabilities: [
      { code: "2000", name: "Payable", amount: 0.1, prior: 12.1 },
      { code: "2100", name: "Card", amount: 0, prior: 0.2 },
    ],
    equity: [
      { code: "3100", name: "Retained earnings", amount: 0, prior: 90 },
      { code: "3900", name: "Current year earnings", amount: 0.2, prior: -7.06 },
    ],
    total_assets: 0.3, total_liabilities: 0.1, total_equity: 0.2,
  });
  assert.deepEqual(csv, {
    filename: "balance-sheet-alpha-2026-11-14.csv",
    rows: [
      "Section,Code,Account,As of 2026-11-14,Prior",
      "Assets,1000,Cash,0.3,95.24",
      "Assets,,Total assets,0.3,95.24",
      "Liabilities,2000,Payable,0.1,12.1",
      "Liabilities,2100,Card,0,0.2",
      "Liabilities,,Total liabilities,0.1,12.3",
      "Equity,3100,Retained earnings,0,90",
      "Equity,3900,Current year earnings,0.2,-7.06",
      "Equity,,Total equity,0.2,82.94",
      ",,Total liabilities & equity,0.3,95.24",
    ],
  });
});

test("employee CSV keeps missing line priors blank and totals only the available prior amounts", async () => {
  const { rows } = await downloadBalanceSheet({
    assets: [{ code: "1000", name: "Cash", amount: 15, prior: null }],
    liabilities: [],
    equity: [{ code: "3900", name: "Current year earnings", amount: 15, prior: -0.03 }],
    total_assets: 15, total_liabilities: 0, total_equity: 15,
  });
  assert.deepEqual(rows.slice(1), [
    "Assets,1000,Cash,15,",
    "Assets,,Total assets,15,0",
    "Liabilities,,Total liabilities,0,0",
    "Equity,3900,Current year earnings,15,-0.03",
    "Equity,,Total equity,15,-0.03",
    ",,Total liabilities & equity,15,-0.03",
  ]);
});

async function downloadCashFlow(flow) {
  const tab = setup(statements.find(({ view }) => view === "cash_flow"));
  tab.render();
  tab.flush();
  tab.request.resolve({ client_id: tab.request.client, period: tab.request.date, label: "November 2026", ...flow });
  await tab.request.promise;
  return tab.download(tab.render()("Button"));
}

test("employee cash flow CSV totals only current amounts with the statement signs and cents", async () => {
  const csv = await downloadCashFlow({
    opening_cash: 25,
    inflows: [
      { code: "4000", name: "Sales", amount: 0.2, prior: 18 },
      { code: "4100", name: "Interest", amount: -0.1, prior: 0 },
      { code: "4200", name: "Fees", amount: 0, prior: 12 },
    ],
    outflows: [
      { code: "5000", name: "Supplies", amount: 0.4, prior: 9 },
      { code: "5100", name: "Postage", amount: -0.07, prior: 0 },
      { code: "5200", name: "Rent", amount: 0, prior: 50 },
    ],
    net_change: -0.17, closing_cash: 24.83,
  });
  assert.deepEqual(csv, {
    filename: "cash-flow-alpha-2026-11.csv",
    rows: [
      "Section,Code,Line,November 2026",
      ",,Opening cash,25",
      "Money in,4000,Sales,0.2",
      "Money in,4100,Interest,0.1",
      "Money in,4200,Fees,0",
      ",,Total cash in,0.3",
      "Money out,5000,Supplies,-0.4",
      "Money out,5100,Postage,-0.07",
      "Money out,5200,Rent,0",
      ",,Total cash out,-0.47",
      ",,Net change,-0.17",
      ",,Closing cash,24.83",
    ],
  });
});

test("employee cash flow CSV includes zero subtotals for empty sections", async () => {
  const csv = await downloadCashFlow({ opening_cash: 25, inflows: [], outflows: [], net_change: 0, closing_cash: 25 });
  assert.deepEqual(csv, {
    filename: "cash-flow-alpha-2026-11.csv",
    rows: [
      "Section,Code,Line,November 2026",
      ",,Opening cash,25",
      ",,Total cash in,0",
      ",,Total cash out,0",
      ",,Net change,0",
      ",,Closing cash,25",
    ],
  });
});
