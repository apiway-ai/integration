/**
 * Automations that start from a report of a service connected to Apiway (HubSpot deals, GA4 rows…): every
 * minute, each enabled one whose interval has passed reads its report and runs once per NEW row. The very
 * first read only remembers what is there — an automation never floods the destinations with the past.
 * Start it only where runsBackgroundWork() (lib/slot.ts) says so — the template's instrumentation.ts does.
 */
import { createHash } from "node:crypto";

import { apiway } from "@/apiway-kit/sdk";

import type { Rec } from "./model";
import { execute } from "./run";
import { hasSeenAny, listFlows, markSeen, seenKeys } from "./store";

const g = globalThis as unknown as { __flowPoller?: ReturnType<typeof setInterval>; __flowPolled?: Map<string, number> };

async function pollOnce(): Promise<void> {
  const polled = (g.__flowPolled ??= new Map());
  for (const { flow } of await listFlows()) {
    if (!flow.enabled || flow.source.type !== "connector") continue;
    const s = flow.source.settings;
    const every = Math.max(5, Number(s.every) || 15) * 60_000;
    if (Date.now() - (polled.get(flow.id) ?? 0) < every) continue;
    polled.set(flow.id, Date.now());
    try {
      const to = new Date().toISOString().slice(0, 10);
      const from = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
      const report = await apiway.connectors.read({ connector: String(s.connector ?? ""), report: String(s.report ?? ""), from, to, limit: 200 });
      const records: Rec[] = report.rows.map((row) => Object.fromEntries(report.columns.map((c, i) => [c, row[i]])));
      const keyed = records.map((r) => ({ r, key: createHash("sha256").update(JSON.stringify(r)).digest("hex").slice(0, 32) }));
      const first = !(await hasSeenAny(flow.id));
      const seen = await seenKeys(flow.id, keyed.map((k) => k.key));
      const fresh = keyed.filter((k) => !seen.has(k.key));
      // "__start" marks the first read even when the report was empty, so the next new row does run.
      await markSeen(flow.id, [...fresh.map((k) => k.key), ...(first ? ["__start"] : [])]);
      if (!first) for (const { r } of fresh) await execute(flow, r);
    } catch (e) {
      await apiway.reportError(e, { path: `/automations/${flow.id}` });
    }
  }
}

export function startFlowPoller(): void {
  if (g.__flowPoller) return;
  g.__flowPoller = setInterval(() => void pollOnce().catch((e) => console.error("[flow-ui] poll:", e)), 60_000);
}
