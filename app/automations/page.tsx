import { btn, pageTitle } from "@/apiway-kit/design-system";
import { FlowList } from "@/components/flow-ui/FlowList";
import { FlowTabs } from "@/components/flow-ui/Tabs";
import { Shell } from "@/components/Shell";
import { createFlow } from "@/lib/flow-ui/actions";
import { listFlows, openErrors } from "@/lib/flow-ui/store";
import { t } from "@/lib/flow-ui/t";

/** The list, like Lead Transfer's: each automation with its services, switch, runs and last error, in folders. */
export default async function AutomationsPage() {
  const [rows, errors] = [await listFlows(), await openErrors()];
  return (
    <Shell
      active="automations"
      action={
        <form action={createFlow}>
          <button type="submit" className={btn}>{t("New automation")}</button>
        </form>
      }
    >
      <h1 className={pageTitle}>{t("Automations")}</h1>
      <FlowTabs active="list" errors={errors.length} />
      <FlowList
        rows={rows.map((r) => ({
          id: r.flow.id,
          name: r.flow.name,
          folder: r.flow.folder,
          enabled: r.flow.enabled,
          source: r.flow.source.type,
          destinations: r.flow.destinations.map((d) => d.type),
          runs: r.runs,
          lastError: r.lastError,
        }))}
      />
    </Shell>
  );
}
