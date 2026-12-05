/**
 * Automations in the database, seeded from `flows.json`. The file is what the AGENT writes; the screens
 * edit the rows. A flow in the file with a higher `rev` than the one the app last took replaces the row
 * (the agent changed it on the person's request); a flow only the person made stays. Server only.
 */
import { randomBytes } from "node:crypto";

import flowsFile from "@/flows.json";
import { one, query } from "@/lib/db";

import type { RunResult } from "./engine";
import { Flow, FlowsFile, type Rec } from "./model";

export type FlowRow = { flow: Flow; secret: string; runs: number; lastRunAt: string | null; lastError: string | null };
export type RunRow = { id: string; flowId: string; status: string; input: Rec; steps: RunResult["steps"]; error: string | null; failedStep: string | null; retryOf: string | null; resolved: boolean; createdAt: string };

const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null);
const json = <T>(v: unknown, fallback: T): T => (v === null || v === undefined ? fallback : typeof v === "string" ? (JSON.parse(v) as T) : (v as T));
const g = globalThis as unknown as { __flowsSynced?: Promise<void> };

async function syncFromFile(): Promise<void> {
  const file = FlowsFile.safeParse(flowsFile);
  if (!file.success) {
    console.error("[flow-ui] flows.json does not match lib/flow-ui/model.ts:", file.error.issues.slice(0, 3));
    return;
  }
  const have = new Map((await query<{ id: string; file_rev: number }>("select id, file_rev from flow_ui_flows")).map((r) => [r.id, Number(r.file_rev)]));
  for (const f of file.data.flows) {
    const rev = have.get(f.id);
    if (rev === undefined) {
      await query("insert into flow_ui_flows (id, doc, file_rev, secret) values ($1, $2::jsonb, $3, $4) on conflict (id) do nothing", [f.id, JSON.stringify(f), f.rev, newSecret()]);
    } else if (f.rev > rev) {
      await query("update flow_ui_flows set doc = $2::jsonb, file_rev = $3, deleted = false, updated_at = now() where id = $1", [f.id, JSON.stringify(f), f.rev]);
    }
  }
}

/** Once per process: the file's flows into the database. */
export function ensureSynced(): Promise<void> {
  return (g.__flowsSynced ??= syncFromFile().catch((e) => {
    g.__flowsSynced = undefined;
    throw e;
  }));
}

export function newSecret(): string {
  return randomBytes(18).toString("base64url");
}

type Row = { id: string; doc: unknown; secret: string; runs: number; last_run_at: unknown; last_error: string | null };

function toFlowRow(r: Row): FlowRow | null {
  const parsed = Flow.safeParse(json(r.doc, {}));
  if (!parsed.success) return null;
  return { flow: parsed.data, secret: r.secret, runs: Number(r.runs) || 0, lastRunAt: iso(r.last_run_at), lastError: r.last_error };
}

export async function listFlows(): Promise<FlowRow[]> {
  await ensureSynced();
  const rows = await query<Row>("select id, doc, secret, runs, last_run_at, last_error from flow_ui_flows where not deleted order by created_at");
  return rows.map(toFlowRow).filter((x): x is FlowRow => !!x);
}

export async function getFlow(id: string): Promise<FlowRow | null> {
  await ensureSynced();
  const r = await one<Row>("select id, doc, secret, runs, last_run_at, last_error from flow_ui_flows where id = $1 and not deleted", [id]);
  return r ? toFlowRow(r) : null;
}

export async function saveFlowDoc(flow: Flow): Promise<void> {
  await query(
    `insert into flow_ui_flows (id, doc, file_rev, secret) values ($1, $2::jsonb, 0, $3)
     on conflict (id) do update set doc = excluded.doc, deleted = false, updated_at = now()`,
    [flow.id, JSON.stringify(flow), newSecret()],
  );
}

export async function markDeleted(id: string): Promise<void> {
  await query("update flow_ui_flows set deleted = true, updated_at = now() where id = $1", [id]);
}

export async function recordRun(flowId: string, input: Rec, result: RunResult, retryOf: string | null = null): Promise<string> {
  const r = await one<{ id: string }>(
    `insert into flow_ui_runs (flow_id, status, input, steps, error, failed_step, retry_of) values ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7) returning id::text as id`,
    [flowId, result.status, JSON.stringify(input), JSON.stringify(result.steps), result.error ?? null, result.failedStep ?? null, retryOf],
  );
  await query("update flow_ui_flows set runs = runs + 1, last_run_at = now(), last_error = $2 where id = $1", [flowId, result.status === "failed" ? (result.error ?? "failed") : null]);
  // The retry stands for the old run from now on: a failed retry is the one left in Errors.
  if (retryOf) await query("update flow_ui_runs set resolved = true where id = $1", [retryOf]);
  return r!.id;
}

type RunDb = { id: string; flow_id: string; status: string; input: unknown; steps: unknown; error: string | null; failed_step: string | null; retry_of: string | null; resolved: boolean; created_at: unknown };
const RUN = "select id::text as id, flow_id, status, input, steps, error, failed_step, retry_of::text as retry_of, resolved, created_at from flow_ui_runs";

function toRun(r: RunDb): RunRow {
  return {
    id: r.id,
    flowId: r.flow_id,
    status: r.status,
    input: json<Rec>(r.input, {}),
    steps: json<RunResult["steps"]>(r.steps, []),
    error: r.error,
    failedStep: r.failed_step,
    retryOf: r.retry_of,
    resolved: !!r.resolved,
    createdAt: iso(r.created_at) ?? "",
  };
}

/** Failed runs still open ("Run again" or Dismiss closes one; a failed retry is its own new entry). */
export async function openErrors(limit = 200): Promise<RunRow[]> {
  return (await query<RunDb>(`${RUN} where status = 'failed' and not resolved order by created_at desc limit $1`, [limit])).map(toRun);
}

export async function getRun(id: string): Promise<RunRow | null> {
  if (!/^\d+$/.test(id)) return null;
  const r = await one<RunDb>(`${RUN} where id = $1`, [id]);
  return r ? toRun(r) : null;
}

export async function resolveRun(id: string): Promise<void> {
  await query("update flow_ui_runs set resolved = true where id = $1", [id]);
}

export async function recentRuns(flowId: string, limit = 20): Promise<RunRow[]> {
  return (await query<RunDb>(`${RUN} where flow_id = $1 order by created_at desc limit $2`, [flowId, limit])).map(toRun);
}

/** Connector polling: which rows were already seen (so nothing runs twice). */
export async function seenKeys(flowId: string, keys: string[]): Promise<Set<string>> {
  if (!keys.length) return new Set();
  const rows = await query<{ key: string }>("select key from flow_ui_seen where flow_id = $1 and key = any($2)", [flowId, keys]);
  return new Set(rows.map((r) => r.key));
}

export async function hasSeenAny(flowId: string): Promise<boolean> {
  return !!(await one("select 1 from flow_ui_seen where flow_id = $1 limit 1", [flowId]));
}

export async function markSeen(flowId: string, keys: string[]): Promise<void> {
  for (const key of keys) await query("insert into flow_ui_seen (flow_id, key) values ($1, $2) on conflict do nothing", [flowId, key]);
}
