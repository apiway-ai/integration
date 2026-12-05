/**
 * The engine: one record through one flow. No database, no network of its own — the steps' work comes in
 * as `impl` (adapters.ts on the server, fakes in tests), so the rules are tested on their own
 * (lib/code-apps/flow-ui.test.ts in Apiway):
 *   - stages run in order; a filter that says no stops the run as "filtered" (not an error);
 *   - a stage that throws stops the run: nothing half-transformed is sent anywhere;
 *   - every destination gets its own mapped copy; one failing does not stop the others;
 *   - a retry can skip destinations that already got the record (no duplicates).
 */
import { applyMapping, passesFilter, type Flow, type Rec, type Step } from "./model";

export type StepContext = { flow: Flow; step: Step; test: boolean };

export type StepImpl = {
  /** Stage: the record after this step, or null to stop here (filtered). */
  stage?: (record: Rec, ctx: StepContext) => Promise<Rec | null>;
  /** Destination: sends the mapped payload; may return a short note ("row 12", "message 881"). */
  send?: (payload: Rec, ctx: StepContext) => Promise<string | void>;
};

export type StepResult = { stepId: string; status: "ok" | "failed" | "filtered" | "skipped"; output?: unknown; error?: string };
export type RunResult = { status: "ok" | "failed" | "filtered"; record: Rec; steps: StepResult[]; error?: string; failedStep?: string };

/** The stages every app has; adapters.ts adds `ai` and the destinations. */
export const BUILT_IN_STAGES: Record<string, StepImpl> = {
  filter: { stage: async (record, { step }) => (passesFilter(record, step.settings) ? record : null) },
  /** Adds / overwrites fields: mapping `{ "fullName": "{{first}} {{last}}" }`. */
  transform: { stage: async (record, { step }) => ({ ...record, ...applyMapping(step.mapping, record) }) },
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 500);

export async function runFlow(
  flow: Flow,
  input: Rec,
  impl: Record<string, StepImpl>,
  opts: { test?: boolean; skipDestinations?: ReadonlySet<string>; onlyDestination?: string } = {},
): Promise<RunResult> {
  const test = !!opts.test;
  const steps: StepResult[] = [{ stepId: flow.source.id, status: "ok", output: input }];
  let record: Rec = { ...input };

  for (const stage of flow.stages) {
    const run = (impl[stage.type] ?? BUILT_IN_STAGES[stage.type])?.stage;
    if (!run) {
      const error = `Unknown step "${stage.type}"`;
      steps.push({ stepId: stage.id, status: "failed", error });
      return { status: "failed", record, steps, error, failedStep: stage.id };
    }
    try {
      const out = await run(record, { flow, step: stage, test });
      if (out === null) {
        steps.push({ stepId: stage.id, status: "filtered" });
        for (const d of flow.destinations) steps.push({ stepId: d.id, status: "skipped" });
        return { status: "filtered", record, steps };
      }
      record = out;
      steps.push({ stepId: stage.id, status: "ok", output: record });
    } catch (e) {
      steps.push({ stepId: stage.id, status: "failed", error: message(e) });
      return { status: "failed", record, steps, error: message(e), failedStep: stage.id };
    }
  }

  let failed: StepResult | undefined;
  for (const dest of flow.destinations) {
    if (opts.skipDestinations?.has(dest.id) || (opts.onlyDestination && opts.onlyDestination !== dest.id)) {
      steps.push({ stepId: dest.id, status: "skipped" });
      continue;
    }
    const send = impl[dest.type]?.send;
    const payload = applyMapping(dest.mapping, record);
    if (!send) {
      const r: StepResult = { stepId: dest.id, status: "failed", output: payload, error: `Unknown step "${dest.type}"` };
      steps.push(r);
      failed ??= r;
      continue;
    }
    try {
      const note = await send(payload, { flow, step: dest, test });
      steps.push({ stepId: dest.id, status: "ok", output: note ? { payload, note } : payload });
    } catch (e) {
      const r: StepResult = { stepId: dest.id, status: "failed", output: payload, error: message(e) };
      steps.push(r);
      failed ??= r;
    }
  }
  return failed ? { status: "failed", record, steps, error: failed.error, failedStep: failed.stepId } : { status: "ok", record, steps };
}

/** Destinations that already got the record in an earlier run — a retry skips them. */
export function deliveredIn(result: Pick<RunResult, "steps">, flow: Pick<Flow, "destinations">): Set<string> {
  const ids = new Set(flow.destinations.map((d) => d.id));
  return new Set(result.steps.filter((s) => s.status === "ok" && ids.has(s.stepId)).map((s) => s.stepId));
}

