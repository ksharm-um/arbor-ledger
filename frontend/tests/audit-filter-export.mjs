import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { compileFunction } from "node:vm";
import { Children } from "react";
import * as runtime from "react/jsx-runtime";
import ts from "typescript";

function event(id, client, kind, title = id, hour = "10") {
  return {
    id, kind, title, ts: `2026-11-15T${hour}:00:00Z`, detail: "Sample, only",
    client_id: client, client_name: `Test ${client}`, actor: "system", actor_type: "system", actor_label: "Test",
    workflow_id: "WF-test", tool: null, verdict: null, to_bot: null, evidence_refs: ["ref1", "ref2"], client_visible: false,
  };
}

function elements(node) {
  if (!node?.props) return [];
  return [node, ...Children.toArray([node.props.children, node.props.action]).flatMap(elements)];
}

function text(children) {
  return Children.toArray(children).map((child) => child.props ? text(child.props.children) : child).join("");
}

function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let request, poll, csv;
  const employeeApi = {
    clients: async () => ["alpha", "beta"].map((id) => ({ client: { id, name: `Test ${id}` } })),
    audit(filters) {
      request = { filters, ...Promise.withResolvers() };
      return request.promise;
    },
  };
  const portal = {
    usePortal: () => ({ meta: { today: "2026-11-15" } }),
    useLive() {}, useToast: () => ({ toast() {} }),
  };
  const window = { setTimeout, clearTimeout, addEventListener() {}, setInterval(fn) { poll = fn; } };
  const link = { click() { csv = resolveObjectURL(this.href).text(); }, remove() {} };
  const document = { addEventListener() {}, createElement: () => link, body: { appendChild() {} } };

  // Keep hook state across renders and defer effects, including cleanup of superseded text timers.
  let cursor;
  const slots = [], effects = [];
  const slot = (current) => (slots[cursor++] ??= { current });
  const react = {
    useId: () => "audit", useRef: slot, useMemo: (fn) => fn(), useCallback: (fn) => slot(fn).current,
    useState(initial) {
      const state = slot(initial);
      return [state.current, (next) => { state.current = typeof next === "function" ? next(state.current) : next; }];
    },
    useEffect(fn, deps) {
      const last = slot();
      if (!deps || !last.current || deps.some((dep, i) => !Object.is(dep, last.current[i]))) {
        effects.push(() => {
          last.cleanup?.();
          last.cleanup = fn();
          last.current = deps;
        });
      }
    },
  };

  // As in ledger-filter-export.mjs, run the real tab, hooks and CSV helper with synthetic replies.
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
    react, "react/jsx-runtime": runtime, "@/lib/api": { employeeApi }, "@/components/providers/portal": portal, "@/lib/bots": bots,
    "@/lib/format": load("lib/format.ts", (name) => name === "./bots" ? bots : require(name)),
    "@/lib/hooks": load("lib/hooks.ts", (name) => name === "react" ? react : portal),
  };
  const components = new Proxy({}, { get: (_, name) => name });
  const { AuditLogTab } = load("components/employee/admin/audit-log-tab.tsx", (name) => imports[name] ?? components);

  function render() {
    cursor = 0;
    const nodes = elements(AuditLogTab());
    const get = (name) => nodes.find(({ type }) => (type.name ?? type) === name)?.props;
    const button = (label) => nodes.find(({ props }) => props.children === label).props;
    const [kind, client] = nodes.filter(({ type }) => type === "Select").map(({ props }) => props);
    const count = text(nodes.find(({ props }) => props.role === "status").props.children);
    return { get, kind, client, count, input: get("Input"), clear: button("Clear"), exportCsv: button("Export CSV") };
  }
  const flush = () => effects.splice(0).forEach((effect) => effect());
  function commit() {
    const view = render();
    flush();
    return view;
  }
  function download(view) {
    csv = undefined;
    view.exportCsv.onClick();
    return csv;
  }
  async function blocked(view) {
    // Exercise the handler as well as the button's disabled state.
    assert.equal(await download(view), undefined, "Export must not download stale or empty rows");
    assert.equal(view.exportCsv.disabled, true);
  }
  async function hidden(view) {
    await blocked(view);
    assert.equal(view.get("AuditTable"), undefined);
    assert.equal(view.count, "");
  }
  async function switchFilters(client_id, kind) {
    const previous = request;
    const first = render();
    assert.equal(request, previous);
    await hidden(first);
    assert.ok(first.get("LoadingBlock"));
    flush();
    assert.notEqual(request, previous);
    assert.deepEqual(request.filters, { limit: 300, client_id, kind });
    const pending = commit();
    await hidden(pending);
    assert.ok(pending.get("LoadingBlock"));
  }
  async function checkCsv(view, rows, total = rows.length) {
    assert.equal(view.exportCsv.disabled, false);
    assert.deepEqual(view.get("AuditTable").rows, rows);
    const count = total === rows.length ? rows.length : `${rows.length} of ${total}`;
    assert.equal(view.count, `${count} ${rows.length === 1 ? "event" : "events"}`);
    assert.equal(await download(view), [
      "Time,Actor,Actor type,Kind,Title,Detail,Tool,Guardrail class,Client,Client ID,Workflow,Handed to,Evidence,Client visible,Event ID",
      ...rows.map((e) => `${e.ts},Test,system,${e.kind},${e.title},"Sample, only",,,${e.client_name},${e.client_id},WF-test,,ref1 ref2,no,${e.id}`),
    ].join("\n"));
    assert.equal(link.download, "arbor-ledger-audit-log-2026-11-15.csv");
  }
  commit();
  return {
    commit, switchFilters, hidden, blocked, checkCsv, poll: () => poll(),
    get request() { return request; },
    async reply(rows, target = request) {
      target.resolve(rows);
      await target.promise;
      return commit();
    },
    async fail() {
      request.reject(new Error("Unavailable"));
      await assert.rejects(request.promise, /Unavailable/);
      return commit();
    },
  };
}

const change = (control, value) => control.onChange({ target: { value } });

test("switching clients hides the previous count, rows and CSV even before effects and ignores late replies", async (t) => {
  const tab = setup(t);
  const alpha = event("A1", "alpha", "upload");
  const beta = event("B1", "beta", "decision");
  change((await tab.reply([])).client, "alpha");
  tab.commit();
  assert.deepEqual(tab.request.filters, { limit: 300, client_id: "alpha", kind: undefined });
  const current = await tab.reply([alpha]);
  await tab.checkCsv(current, [alpha]);
  const original = tab.request;
  tab.poll();
  const late = tab.request;
  assert.notEqual(late, original);
  change(current.client, "beta");
  await tab.switchFilters("beta");
  await tab.checkCsv(await tab.reply([beta]), [beta]);
  await tab.checkCsv(await tab.reply([alpha], late), [beta]);
});

test("a kind switch within a client blocks exports through failure, retry and empty results", async (t) => {
  const tab = setup(t);
  const initial = await tab.reply([]);
  change(initial.client, "beta");
  change(initial.kind, "upload");
  tab.commit();
  assert.deepEqual(tab.request.filters, { limit: 300, client_id: "beta", kind: "upload" });
  const current = await tab.reply([event("B2", "beta", "upload")]);
  change(current.kind, "decision");
  await tab.switchFilters("beta", "decision");
  const failure = await tab.fail();
  await tab.hidden(failure);
  failure.get("ErrorState").onRetry();
  await tab.hidden(tab.commit());
  const decision = event("B3", "beta", "decision");
  const selected = await tab.reply([decision]);
  await tab.checkCsv(selected, [decision]);
  change(selected.kind, "approval");
  await tab.switchFilters("beta", "approval");
  const empty = await tab.reply([]);
  assert.ok(empty.get("EmptyState"));
  assert.equal(empty.count, "0 events");
  await tab.blocked(empty);
});

test("typing and Clear cannot export the preceding text filter during the 150 ms debounce", async (t) => {
  const tab = setup(t);
  const older = event("A2", "alpha", "upload", "Draft");
  const newer = event("B4", "beta", "decision", "Final", "11");
  const initial = await tab.reply([older, newer]);
  const request = tab.request;
  change(initial.input, "draft");
  await tab.blocked(tab.commit());
  t.mock.timers.tick(150);
  const draft = tab.commit();
  await tab.checkCsv(draft, [older], 2);
  change(draft.input, "fi");
  await tab.blocked(tab.commit());
  t.mock.timers.tick(100);
  change(tab.commit().input, " FINAL ");
  await tab.blocked(tab.commit());
  t.mock.timers.tick(149);
  await tab.blocked(tab.commit());
  t.mock.timers.tick(1);
  const final = tab.commit();
  await tab.checkCsv(final, [newer], 2);
  final.clear.onClick();
  await tab.blocked(tab.commit());
  t.mock.timers.tick(149);
  await tab.blocked(tab.commit());
  t.mock.timers.tick(1);
  await tab.checkCsv(tab.commit(), [newer, older]);
  assert.equal(tab.request, request);
});

test("Clear waits for the text filter even if the unfiltered server reply arrives first", async (t) => {
  const tab = setup(t);
  const initial = await tab.reply([]);
  change(initial.client, "alpha");
  change(initial.kind, "upload");
  change(initial.input, "draft");
  tab.commit();
  t.mock.timers.tick(150);
  const draft = event("A6", "alpha", "upload", "Draft");
  const final = event("A7", "alpha", "upload", "Final");
  const other = event("B5", "beta", "decision", "Other", "12");
  const selected = await tab.reply([draft, final]);
  await tab.checkCsv(selected, [draft], 2);
  selected.clear.onClick();
  await tab.switchFilters();
  await tab.blocked(await tab.reply([draft, final, other]));
  t.mock.timers.tick(150);
  await tab.checkCsv(tab.commit(), [other, draft, final]);
});

test("a refresh of the same request retains the last valid filtered CSV even on failure", async (t) => {
  const tab = setup(t);
  const match = event("A3", "alpha", "upload", "Draft");
  const other = event("A4", "alpha", "decision", "Final");
  change((await tab.reply([match, other])).input, "draft");
  tab.commit();
  t.mock.timers.tick(150);
  const original = tab.request;
  tab.poll();
  assert.notEqual(tab.request, original);
  assert.deepEqual(tab.request.filters, original.filters);
  await tab.checkCsv(tab.commit(), [match], 2);
  await tab.checkCsv(await tab.fail(), [match], 2);
  tab.poll();
  const next = event("A5", "alpha", "upload", "Draft update");
  await tab.checkCsv(await tab.reply([next, other]), [next], 2);
});
