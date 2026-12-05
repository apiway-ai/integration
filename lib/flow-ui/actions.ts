"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { apiway } from "@/apiway-kit/sdk";
import { requireOwner } from "@/lib/viewer";

import { IMPL } from "./adapters";
import { runFlow, type RunResult } from "./engine";
import { Flow, sampleOf, type Rec } from "./model";
import { retry } from "./run";
import { getFlow, markDeleted, resolveRun, saveFlowDoc } from "./store";

type Saved = { ok: true } | { ok: false; error: string };

/** A new automation: a webhook in, a message to the owner out — then the person shapes it. */
export async function createFlow(): Promise<void> {
  await requireOwner();
  const id = `flow-${randomBytes(4).toString("hex")}`;
  await saveFlowDoc(
    Flow.parse({
      id,
      name: "New automation",
      source: { id: "source", type: "webhook", settings: { sample: JSON.stringify({ name: "Anna", email: "anna@example.com", amount: 1200 }, null, 2) } },
      stages: [],
      destinations: [{ id: "d1", type: "notify", mapping: { title: "New record", text: "{{name}} — {{amount}}" } }],
    }),
  );
  redirect(`/automations/${id}`);
}

export async function saveFlow(doc: unknown): Promise<Saved> {
  await requireOwner();
  const parsed = Flow.safeParse(doc);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const flow = parsed.data;
  if (flow.enabled && flow.source.type === "app") {
    const app = String(flow.source.settings.app ?? "");
    const event = String(flow.source.settings.event ?? "");
    try {
      if (!(await apiway.available("apps.connect")) && !(await apiway.ask("apps.connect", "to start automations from your other apps' events"))) {
        return { ok: false, error: "Allow links with your other apps in App Factory, then save again." };
      }
      if (app && event) await apiway.apps.subscribe(app, event);
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }
  await saveFlowDoc(flow);
  revalidatePath("/automations");
  return { ok: true };
}

export async function setFlowEnabled(id: string, enabled: boolean): Promise<Saved> {
  await requireOwner();
  const row = await getFlow(id);
  if (!row) return { ok: false, error: "Not found" };
  return saveFlow({ ...row.flow, enabled });
}

export async function moveFlow(id: string, folder: string): Promise<void> {
  await requireOwner();
  const row = await getFlow(id);
  if (row) await saveFlowDoc({ ...row.flow, folder: folder.trim().slice(0, 60) });
  revalidatePath("/automations");
}

export async function deleteFlow(id: string): Promise<void> {
  await requireOwner();
  await markDeleted(id);
  revalidatePath("/automations");
}

export type TestResult = { status: RunResult["status"]; record: Rec; steps: RunResult["steps"]; error?: string };

/**
 * "Test" on a step, with the source's test data: the source shows the record; a stage runs the stages up
 * to it (nothing is sent); a destination runs all stages and really sends to THAT destination only.
 */
export async function testStep(doc: unknown, stepId: string): Promise<TestResult> {
  await requireOwner();
  const parsed = Flow.safeParse(doc);
  if (!parsed.success) return { status: "failed", record: {}, steps: [], error: parsed.error.issues[0]?.message ?? "Invalid automation" };
  const flow = parsed.data;
  const sample = sampleOf(flow);
  if (stepId === flow.source.id) return { status: "ok", record: sample, steps: [] };
  const at = flow.stages.findIndex((s) => s.id === stepId);
  const upTo: Flow = at >= 0 ? { ...flow, stages: flow.stages.slice(0, at + 1) } : flow;
  const r = await runFlow(upTo, sample, IMPL, { test: true, onlyDestination: at >= 0 ? "__stages-only__" : stepId });
  return { status: r.status, record: r.record, steps: r.steps, error: r.error };
}

export async function retryRun(runId: string, flowId: string): Promise<Saved> {
  await requireOwner();
  const row = await getFlow(flowId);
  if (!row) return { ok: false, error: "The automation was deleted." };
  const r = await retry(runId, row.flow);
  revalidatePath("/automations/errors");
  if (!r) return { ok: false, error: "Run not found" };
  return r.status === "failed" ? { ok: false, error: r.error ?? "Failed again" } : { ok: true };
}

export async function dismissRun(runId: string): Promise<void> {
  await requireOwner();
  if (/^\d+$/.test(runId)) await resolveRun(runId);
  revalidatePath("/automations/errors");
}
