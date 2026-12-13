// node --test tests/use-api-errors.mjs (requires native TypeScript support and registerHooks)
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, before, beforeEach, test } from "node:test";

// Load the real hook with this file's React and portal stubs.
const hookPath = "../src/lib/hooks.ts";
let runHook;
before(async () => {
  const mocks = registerHooks({
    resolve(name, context, next) {
      if (name === "react" || name === "@/components/providers/portal") {
        return { url: import.meta.url, shortCircuit: true };
      }
      if (name === hookPath) return { ...next(name, context), format: "module-typescript" };
      return next(name, context);
    },
  });
  try {
    runHook = (await import(hookPath)).useApi;
  } finally {
    mocks.deregister();
  }
});

let slots, cursor, effects, requests, poll;
beforeEach(() => {
  slots = [];
  requests = [];
  poll = undefined;
  globalThis.document = { addEventListener() {}, hidden: false };
  globalThis.window = {
    addEventListener() {},
    setInterval(fn) { poll = fn; },
  };
});
after(() => {
  delete globalThis.document;
  delete globalThis.window;
});

// Each render visits the same slots in order. Run effects separately to inspect the first render.
function nextSlot(current) {
  return (slots[cursor++] ??= { current });
}
export { nextSlot as useRef };

export function useState(initial) {
  const state = nextSlot(initial);
  function set(next) {
    state.current = typeof next === "function" ? next(state.current) : next;
  }
  return [state.current, set];
}

export function useCallback(fn) {
  return nextSlot(fn).current;
}

export function useEffect(fn, deps) {
  const last = nextSlot();
  if (!deps || !last.current || deps.some((dep, i) => !Object.is(dep, last.current[i]))) {
    effects.push(() => {
      last.current = deps;
      fn();
    });
  }
}

export function useLive() {}
export function useToast() {}

function render(id, keepPrevious = false) {
  cursor = 0;
  effects = [];
  return runHook(() => {
    const request = Promise.withResolvers();
    requests.push({ id, ...request });
    return request.promise;
  }, { deps: [id], keepPrevious });
}

function flushEffects() {
  for (const effect of effects.splice(0)) effect();
}

function commit(id) {
  const result = render(id);
  flushEffects();
  return result;
}

test("B starts loading without A's failure before effects run", async () => {
  commit("A");
  const failure = new Error("Unavailable");
  requests[0].reject(failure);
  await Promise.resolve();
  assert.equal(commit("A").error, failure);

  const first = render("B");
  assert.equal(requests.length, 1);
  assert.equal(first.error, null);
  assert.equal(first.data, undefined);
  assert.equal(first.loading, true);
  assert.equal(first.refreshing, false);
  flushEffects();
  assert.equal(requests[1].id, "B");
  const other = new Error("Unavailable");
  requests[1].reject(other);
  await Promise.resolve();
  assert.equal(commit("B").error, other);
  assert.equal(render("C", true).error, null);
});

test("a late failure for A cannot replace B's result", async () => {
  commit("A");
  commit("B");
  requests[1].resolve("B detail");
  await Promise.resolve();
  requests[0].reject(new Error("A failed"));
  await Promise.resolve();
  const result = render("B");
  assert.equal(result.data, "B detail");
  assert.equal(result.error, null);
});

test("retry clears the current error and loads the same document", async () => {
  commit("A");
  requests[0].reject(new Error("A failed"));
  await Promise.resolve();
  const failed = commit("A");
  assert.equal(failed.error.message, "A failed");
  assert.equal(failed.loading, false);
  const retry = failed.refresh();
  const pending = render("A");
  assert.equal(pending.loading, true);
  assert.equal(pending.error, null);
  assert.equal(requests[1].id, "A");
  requests[1].resolve("A detail");
  await retry;
  assert.equal(render("A").data, "A detail");
});

test("a failed poll keeps the last good data and respects keepPrevious on a switch", async () => {
  commit("A");
  const data = { id: "A" };
  requests[0].resolve(data);
  await Promise.resolve();
  poll();
  requests[1].reject(new Error("Offline"));
  await Promise.resolve();
  const current = commit("A");
  assert.equal(current.data, data);
  assert.equal(current.error, null);
  assert.equal(current.loading, false);
  assert.equal(current.refreshing, false);
  const kept = render("B", true);
  assert.equal(kept.data, data);
  assert.equal(kept.refreshing, true);
  const hidden = render("B", false);
  assert.equal(hidden.data, undefined);
  assert.equal(hidden.loading, true);
});
