/**
 * Running an automation for real: the engine with the server's adapters, the run in the log, the flow's
 * counters, and a Telegram message (and a letter, when the flow has an address) to the owner when it fails —
 * at most once an hour per flow and error.
 * Every trigger ends here — the webhook route, another app's event, the report poller, "Run again".
 */
import { apiway } from "@/apiway-kit/sdk";
import { publishedUrl } from "@/lib/app-url";

import { IMPL } from "./adapters";
import { deliveredIn, runFlow, type RunResult } from "./engine";
import type { Flow, Rec } from "./model";
import { getRun, recordRun } from "./store";

const g = globalThis as unknown as { __flowNotified?: Map<string, number> };

async function tellOwner(flow: Flow, result: RunResult): Promise<void> {
  if (!flow.notifyOnError) return;
  // Digits out: "row 12 failed" / "row 13 failed" is one error, not a message per record.
  const key = `${flow.id}:${result.failedStep}:${(result.error ?? "").replace(/\d+/g, "#")}`;
  const sent = (g.__flowNotified ??= new Map());
  if (Date.now() - (sent.get(key) ?? 0) < 3_600_000) return;
  if (sent.size > 1000) sent.clear();
  sent.set(key, Date.now());
  const url = publishedUrl() ? `${publishedUrl()}/automations/errors` : undefined;
  await apiway.notify({ title: `Automation failed: ${flow.name}`, text: result.error ?? "", url }).catch(() => undefined);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(flow.notifyEmail)) {
    const text = `${result.error ?? ""}${url ? `\n\nRun again: ${url}` : ""}`;
    await apiway.email.send({ to: flow.notifyEmail, subject: `Automation failed: ${flow.name}`, text }).catch(() => undefined);
  }
}

export async function execute(flow: Flow, input: Rec, retryOf: string | null = null, skip?: ReadonlySet<string>): Promise<RunResult> {
  const result = await runFlow(flow, input, IMPL, { skipDestinations: skip });
  await recordRun(flow.id, input, result, retryOf);
  if (result.status === "failed") {
    await tellOwner(flow, result);
    await apiway.reportError(new Error(`Automation "${flow.name}" failed at ${result.failedStep}: ${result.error}`), { path: `/automations/${flow.id}` });
  }
  return result;
}

/** "Run again" on a failed run: the same record, skipping destinations that already got it. */
export async function retry(runId: string, flow: Flow): Promise<RunResult | null> {
  const run = await getRun(runId);
  if (!run || run.flowId !== flow.id) return null;
  // Everything delivered anywhere up the retry chain: a retry that failed at a stage lists no destinations.
  const skip = new Set<string>();
  let at: typeof run | null = run;
  for (let depth = 0; at && depth < 50; depth++) {
    for (const id of deliveredIn(at, flow)) skip.add(id);
    at = at.retryOf ? await getRun(at.retryOf) : null;
  }
  return execute(flow, run.input, run.id, skip);
}

/** Records one webhook / event body brings: an array → one run per item. */
export function recordsOf(body: unknown): Rec[] {
  const list = Array.isArray(body) ? body : [body];
  return list.slice(0, 100).map((x) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Rec) : { value: x }));
}
