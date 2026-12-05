import Link from "next/link";

import { card, pageTitle, tableWrap, td, th, tr } from "@/apiway-kit/design-system";
import { ErrorActions } from "@/components/flow-ui/ErrorActions";
import { FlowTabs } from "@/components/flow-ui/Tabs";
import { Shell } from "@/components/Shell";
import { adapterDef } from "@/lib/flow-ui/catalog";
import { listFlows, openErrors } from "@/lib/flow-ui/store";
import { t } from "@/lib/flow-ui/t";
import { dateText } from "@/lib/i18n";

/** Lead Transfer's "Errors": what failed, where and why, with "Run again" (destinations that got it are skipped). */
export default async function ErrorsPage() {
  const [errors, rows] = [await openErrors(), await listFlows()];
  const flows = new Map(rows.map((r) => [r.flow.id, r.flow]));
  const stepName = (flowId: string, stepId: string | null) => {
    const f = flows.get(flowId);
    const s = f && [f.source, ...f.stages, ...f.destinations].find((x) => x.id === stepId);
    return s ? s.name || t(adapterDef(s.type)?.label ?? s.type) : (stepId ?? "—");
  };
  return (
    <Shell active="automations">
      <h1 className={pageTitle}>{t("Errors")}</h1>
      <FlowTabs active="errors" errors={errors.length} />
      {errors.length ? (
        <div className={tableWrap}>
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>{t("When")}</th>
                <th className={th}>{t("Automation")}</th>
                <th className={th + " hidden md:table-cell"}>{t("Step")}</th>
                <th className={th}>{t("Reason")}</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {errors.map((e) => (
                <tr key={e.id} className={tr}>
                  <td className={td + " whitespace-nowrap"}>{dateText(e.createdAt, true)}</td>
                  <td className={td}>
                    <Link href={`/automations/${e.flowId}`} className="hover:underline">{flows.get(e.flowId)?.name ?? e.flowId}</Link>
                  </td>
                  <td className={td + " hidden md:table-cell"}>{stepName(e.flowId, e.failedStep)}</td>
                  <td className={td + " max-w-[360px] text-pretty text-app-danger-soft"}>{e.error}</td>
                  <td className={td}>{flows.has(e.flowId) ? <ErrorActions runId={e.id} flowId={e.flowId} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={card + " text-[13px] text-app-ink-muted"}>{t("No errors — everything that ran, arrived.")}</p>
      )}
    </Shell>
  );
}
