"use client";

import { useId, useState, type FormEvent } from "react";
import { FlaskConical, Trash2 } from "lucide-react";
import { StatusText } from "@/components/domain";
import { Panel, Section } from "@/components/fx";
import { useToast } from "@/components/providers/portal";
import { Button, ConfirmDialog, Input } from "@/components/ui";
import { employeeApi } from "@/lib/api";
import { dateTime, timeAgo } from "@/lib/format";
import type { IntegrationStatus, IntegrationUpdate, TestResult } from "@/lib/types";
import {
  MonoValue,
  SaveButton,
  SecretInput,
  SettingRow,
  TestResultLine,
  describedBy,
  useConfirmedAction,
  useIntegrationSave,
} from "./shared";

/** The xAI key, model and base URL, with a test that shows its result in place. */
export function GrokApiSettings({
  status,
  onSaved,
  onTested,
}: {
  status: IntegrationStatus;
  onSaved: (next: IntegrationStatus) => void;
  /** a test updates "last successful call" / "last error" on the server */
  onTested: () => void;
}) {
  const { xai } = status;
  const { toast } = useToast();
  const { busy, isBusy, save, run } = useIntegrationSave(onSaved);
  const confirmed = useConfirmedAction();
  const keyId = useId();
  const modelId = useId();

  /** null = untouched, so the field keeps following the saved model */
  const [modelDraft, setModelDraft] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [removing, setRemoving] = useState(false);
  const [test, setTest] = useState<TestResult | null>(null);
  /** whether a key was saved when the test ran, so a "no key" failure can be explained plainly */
  const [testedWithoutKey, setTestedWithoutKey] = useState(false);

  const model = (modelDraft ?? xai.model).trim();
  const key = apiKey.trim();
  const modelChanged = modelDraft !== null && model !== xai.model;
  const keyChanged = key.length > 0;
  const modelError = modelDraft !== null && model.length === 0 ? "Enter a model name" : null;
  const canSave = (modelChanged || keyChanged) && !modelError;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave || busy) return;
    // send only what changed: an untouched key field must never overwrite the saved key
    const input: IntegrationUpdate = {};
    if (keyChanged) input.xai_api_key = key;
    if (modelChanged) input.xai_model = model;
    const success = keyChanged && modelChanged ? "Grok API key and model saved" : keyChanged ? "Grok API key saved" : "Grok API model updated";
    const next = await save(input, success, "save");
    if (next) {
      setApiKey("");
      setModelDraft(null);
      setTest(null);
    }
  };

  const runTest = () => {
    const withoutKey = !xai.configured;
    return run(() => employeeApi.testGrok(), {
      key: "test",
      error: "The test could not run",
      onSuccess: (result) => {
        setTest(result);
        setTestedWithoutKey(withoutKey);
        toast(
          result.ok
            ? { title: "Grok API responded", tone: "success" }
            : { title: "Grok API test failed", description: result.detail, tone: "error" },
        );
        onTested();
      },
    });
  };

  return (
    <Section
      title="Grok API"
      description="Used by the Grok API driver, the daily briefing and Ask Grok Bot."
      action={xai.configured ? <StatusText tone="emerald">Configured</StatusText> : <StatusText>Not configured</StatusText>}
    >
      <Panel padded={false}>
        <form onSubmit={submit} autoComplete="off">
          <div className="divide-y divide-line">
            <SettingRow
              label="API key"
              control={keyId}
              description={
                xai.configured
                  ? "A key is saved and never shown again. Enter a new one to replace it."
                  : "Stored on the server only. Without a key the bots run on the Simulation."
              }
            >
              <SecretInput
                id={keyId}
                what="API key"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="xai-..."
                autoComplete="new-password"
                spellCheck={false}
                disabled={busy}
                aria-describedby={describedBy(keyId, true)}
                className="max-w-md"
              />
            </SettingRow>
            <SettingRow label="Model" control={modelId} description="The xAI model every Grok API call uses." error={modelError}>
              <Input
                id={modelId}
                value={modelDraft ?? xai.model}
                onChange={(e) => setModelDraft(e.target.value)}
                placeholder={xai.model}
                spellCheck={false}
                autoComplete="off"
                disabled={busy}
                aria-invalid={modelError ? true : undefined}
                aria-describedby={describedBy(modelId, true, modelError)}
                className="max-w-xs font-mono text-[0.8125rem] tracking-[-0.01em]"
              />
            </SettingRow>
            <SettingRow label="Base URL" description="Where Grok API calls go. Set on the server.">
              <MonoValue value={xai.base_url} className="max-w-md" />
            </SettingRow>
          </div>

          <div className="border-t border-line px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <SaveButton dirty={canSave} loading={isBusy("save")} disabled={busy} />
              <Button variant="secondary" icon={<FlaskConical />} loading={isBusy("test")} disabled={busy} onClick={() => void runTest()}>
                Test Grok API
              </Button>
              {xai.configured ? (
                <Button variant="ghost" icon={<Trash2 />} disabled={busy} onClick={() => setRemoving(true)}>
                  Remove key
                </Button>
              ) : null}
              {xai.last_ok_at ? (
                <p className="text-xs leading-5 text-ink-3 sm:ml-auto">
                  Last successful call{" "}
                  <time dateTime={xai.last_ok_at} title={dateTime(xai.last_ok_at)} className="text-ink-2">
                    {timeAgo(xai.last_ok_at)}
                  </time>
                </p>
              ) : xai.configured ? (
                <p className="text-xs leading-5 text-ink-3 sm:ml-auto">No successful call recorded yet. Run a test to confirm the key works.</p>
              ) : null}
            </div>

            {test ? (
              <TestResultLine
                className="mt-3 border-t border-line pt-3"
                result={test}
                okTitle="Grok API is reachable"
                failTitle="Grok API test failed"
                explanation={
                  testedWithoutKey
                    ? "No API key is saved, so there is nothing to reach the Grok API with yet. Paste a key above, save it, then test again."
                    : test.status_code === 401 || test.status_code === 403
                      ? "The Grok API refused the key. Check it, save it again, then test."
                      : test.status_code === null || test.status_code === undefined
                        ? "The Grok API could not be reached from this server. Check the network, then test again."
                        : undefined
                }
                onDismiss={() => setTest(null)}
              />
            ) : null}

            {xai.last_error ? (
              <p role="note" className="mt-3 break-words border-t border-line pt-3 text-xs leading-5 text-danger-fg">
                <span className="font-medium">Last error: </span>
                {xai.last_error}
              </p>
            ) : null}
          </div>
        </form>
      </Panel>

      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        tone="danger"
        title="Remove the Grok API key?"
        description="The Grok API driver and Ask Grok Bot fall back to the Simulation until a new key is saved. Grok Bot routines are not affected."
        confirmLabel="Remove key"
        onConfirm={async () => {
          const next = await confirmed(() => employeeApi.updateIntegrations({ xai_api_key: "" }), "Grok API key removed");
          setTest(null);
          onSaved(next);
        }}
      />
    </Section>
  );
}
