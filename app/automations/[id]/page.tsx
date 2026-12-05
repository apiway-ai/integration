import { notFound } from "next/navigation";

import { card, pageTitle, panelTitle, StatusPill, type StatusTone } from "@/apiway-kit/design-system";
import { FlowEditor } from "@/components/flow-ui/FlowEditor";
import { Shell } from "@/components/Shell";
import { appUrl, publishedUrl } from "@/lib/app-url";
import { getFlow, recentRuns } from "@/lib/flow-ui/store";
import { t } from "@/lib/flow-ui/t";
import { dateText } from "@/lib/i18n";

const TONE: Record<string, StatusTone> = { ok: "ok", failed: "danger", filtered: "neutral" };

/** One automation: the step chain editor and its last runs. */
export default async function AutomationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await getFlow(id);
  if (!row) notFound();
  const runs = await recentRuns(id);
  const base = publishedUrl() || appUrl();
  return (
    <Shell active="automations" back={{ href: "/automations", label: t("Automations") }}>
      <h1 className={pageTitle}>{row.flow.name}</h1>
      <FlowEditor initial={row.flow} webhookUrl={`${base}/webhooks/flow/${row.flow.id}?key=${row.secret}`} />
      <section className={card + " mt-6"}>
        <h2 className={panelTitle}>{t("Recent runs")}</h2>
        {runs.length ? (
          <ul className="mt-3 grid gap-2 text-[12px]">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2">
                <span className="text-app-ink-muted">{dateText(r.createdAt, true)}</span>
                <StatusPill tone={TONE[r.status] ?? "neutral"} size="row">{r.status}</StatusPill>
                {r.error ? <span className="text-app-danger-soft">{r.error}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[13px] text-app-ink-muted">{t("Nothing has run yet.")}</p>
        )}
      </section>
    </Shell>
  );
}
