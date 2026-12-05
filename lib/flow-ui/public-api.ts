/**
 * Automations that start from another of the owner's apps: its event arrives at /webhooks/apiway
 * (lib/app-events.ts) and every enabled flow with that app and event as its source runs.
 */
import { onAppEvent } from "@/lib/app-events";

import { recordsOf, execute } from "./run";
import { listFlows } from "./store";

onAppEvent("*", "*", async (data, from) => {
  const flows = (await listFlows()).filter(
    (r) => r.flow.enabled && r.flow.source.type === "app" && String(r.flow.source.settings.app ?? "") === from.app && String(r.flow.source.settings.event ?? "") === from.event,
  );
  for (const { flow } of flows) for (const rec of recordsOf(data)) await execute(flow, rec);
});
