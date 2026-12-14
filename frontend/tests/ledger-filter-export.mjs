import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { compileFunction } from "node:vm";
import { Children } from "react";
import * as runtime from "react/jsx-runtime";
import ts from "typescript";

function elements(node) {
  if (!node?.props) return [];
  return [node, ...Children.toArray(node.props.children).flatMap(elements)];
}

function entry(id, period, code, status = "posted") {
  return {
    id, period, status, date: `${period}-01`, total: 12, created_by: "employee",
    lines: [
      { account_code: code, account_name: "Test", debit: 12, credit: 0 },
      { account_code: "4000", account_name: "Offset", debit: 0, credit: 12 },
    ],
  };
}

test("Ledger hides old rows and disables CSV until the new period or account loads", async () => {
  let request, refresh, csv;
  const employeeApi = {
    ledger(clientId, filters) {
      request = { clientId, filters, ...Promise.withResolvers() };
      return request.promise;
    },
  };
  const window = { addEventListener() {}, setInterval(fn) { refresh = fn; } };
  const link = { click() { csv = resolveObjectURL(this.href).text(); }, remove() {} };
  const document = { addEventListener() {}, createElement: () => link, body: { appendChild() {} } };

  // Keep hook state between renders and run effects separately, as in use-api-errors.mjs.
  let cursor;
  const slots = [], effects = [];
  const slot = (current) => (slots[cursor++] ??= { current });
  const react = {
    useId: () => "ledger", useRef: slot, useMemo: (fn) => fn(), useCallback: (fn) => slot(fn).current,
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

  // Compile the real tab, hook and CSV helpers in memory. Leave child components unrendered.
  function load(fileName, resolve) {
    const source = readFileSync(new URL(`../src/${fileName}`, import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    const exports = {};
    compileFunction(outputText, ["require", "exports", "window", "document"], { filename: fileName })(resolve, exports, window, document);
    return exports;
  }
  const require = createRequire(import.meta.url);
  const bots = load("lib/bots.ts", require);
  const imports = {
    react, "react/jsx-runtime": runtime, "@/lib/api": { employeeApi }, "@/lib/bots": bots,
    "@/lib/format": load("lib/format.ts", (name) => name === "./bots" ? bots : require(name)),
    "@/lib/hooks": load("lib/hooks.ts", (name) => name === "react" ? react : { useLive() {} }),
  };
  const components = new Proxy({}, { get: (_, name) => name });
  const { LedgerTab } = load("components/employee/clients/tabs/LedgerTab.tsx", (name) => imports[name] ?? components);

  let filter = { period: "2026-11", account: "" };
  const periods = ["2026-11", "2026-10"].map((period) => ({ period }));
  const accounts = [{ code: "1000" }, { code: "1100" }];
  function render() {
    cursor = 0;
    const tree = LedgerTab({ clientId: "test", periods, accounts, accountsLoading: false, ...filter, onFilter(next) { filter = next; } });
    const nodes = elements(tree);
    const get = (name) => nodes.find(({ type }) => (type.name ?? type) === name)?.props;
    const [period, account] = nodes.filter(({ type }) => type === "Select").map(({ props }) => props);
    const button = nodes.find(({ props }) => props.children === "Export CSV").props;
    return { get, period, account, button, status: get("Segmented") };
  }
  const flush = () => effects.splice(0).forEach((effect) => effect());
  async function reply(rows) {
    request.resolve(rows);
    await request.promise;
    const view = render();
    flush();
    return view;
  }
  function checkLoading() {
    const { get, period, account, status, button } = render();
    assert.equal(button.disabled, true, "Export CSV must be disabled while filters change");
    assert.ok(!period.disabled && !account.disabled);
    assert.equal(get("Section").count, null);
    assert.ok(status.options.every(({ count }) => count === null));
    assert.ok(get("LoadingBlock"));
    assert.ok(!get("EntriesTable") && !get("SummaryBar"));
  }
  function change(select, value, filters) {
    select.onChange({ target: { value } });
    checkLoading(); // First render, before the fetch effect.
    flush();
    assert.deepEqual(request.filters, filters);
    checkLoading(); // Request in flight.
    flush();
  }
  async function checkCsv({ button }, filename, lines) {
    assert.equal(button.disabled, false);
    button.onClick();
    assert.equal(link.download, filename);
    const rows = (await csv).split("\n").slice(1).map((row) => row.split(","));
    assert.deepEqual(rows.map((cells) => [cells[0], cells[8]]), lines);
  }

  render();
  flush();
  const november = entry("NOV", "2026-11", "1000");
  await reply([november]);
  refresh();
  const late = request;
  const current = render();
  flush();
  await checkCsv(current, "ledger-test-2026-11.csv", [["NOV", "1000"], ["NOV", "4000"]]);

  change(current.period, "2026-10", { period: "2026-10", account: undefined });
  const october = await reply([entry("OCT", "2026-10", "1000")]);
  await checkCsv(october, "ledger-test-2026-10.csv", [["OCT", "1000"], ["OCT", "4000"]]);

  change(october.account, "1100", { period: "2026-10", account: "1100" });
  const selected = await reply(["posted", "rejected", "superseded"].map((status) => entry(status, "2026-10", "1100", status)));
  assert.equal(selected.get("Section").count, 3);
  late.resolve([november]);
  await late.promise;
  selected.status.onChange("rejected");
  await checkCsv(render(), "ledger-test-2026-10-1100.csv", [
    ["rejected", "1100"], ["rejected", "4000"], ["superseded", "1100"], ["superseded", "4000"],
  ]);
});
