/** Runs once when the server starts: the database, then the report poller of the automations. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { migrate } = await import("./lib/migrate");
  await migrate();
  // The preview shares the database with the published app — only one of them may poll and send.
  const { runsBackgroundWork } = await import("./lib/slot");
  if (!runsBackgroundWork()) return;
  const { startFlowPoller } = await import("./lib/flow-ui/poller");
  startFlowPoller();
}

/**
 * Every server error goes to Apiway, as in the base starter (this file replaces the base one, so it has
 * to carry this too).
 */
export async function onRequestError(error: unknown, request: { path: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { apiway } = await import("./apiway-kit/sdk");
  await apiway.reportError(error, { path: request.path });
}
