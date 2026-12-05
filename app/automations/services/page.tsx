import { card, pageTitle, StatusPill } from "@/apiway-kit/design-system";
import { StepIcon } from "@/components/flow-ui/StepIcon";
import { FlowTabs } from "@/components/flow-ui/Tabs";
import { Shell } from "@/components/Shell";
import { serviceReady } from "@/lib/flow-ui/adapters";
import { ADAPTERS, SERVICES } from "@/lib/flow-ui/catalog";
import { listFlows, openErrors } from "@/lib/flow-ui/store";
import { t } from "@/lib/flow-ui/t";

/** Lead Transfer's "Connected apps": each service, whether it is connected, how, and which automations use it. */
export default async function ServicesPage() {
  const [rows, errors] = [await listFlows(), await openErrors()];
  const used = new Map<string, number>();
  for (const { flow } of rows) {
    const services = new Set([flow.source, ...flow.stages, ...flow.destinations].map((s) => ADAPTERS.find((a) => a.id === s.type)?.service).filter(Boolean) as string[]);
    for (const s of services) used.set(s, (used.get(s) ?? 0) + 1);
  }
  const settings = process.env.APIWAY_APP_SETTINGS_URL?.trim();
  const cards = await Promise.all(
    Object.entries(SERVICES).map(async ([id, s]) => {
      const defs = ADAPTERS.filter((a) => a.service === id);
      const env = [...new Set(defs.flatMap((a) => a.env ?? []))];
      const scope = defs.find((a) => a.scope)?.scope;
      return { id, ...s, env, ready: await serviceReady(env, scope).catch(() => false) };
    }),
  );
  return (
    <Shell active="automations">
      <h1 className={pageTitle}>{t("Connected services")}</h1>
      <FlowTabs active="services" errors={errors.length} />
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => (
          <li key={c.id} className={card + " flex gap-3"}>
            <StepIcon icon={c.icon} size={40} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[14px] font-medium">{t(c.label)}</h2>
                <StatusPill tone={c.ready ? "ok" : "warn"} size="row">{c.ready ? t("Connected") : t("Not connected")}</StatusPill>
              </div>
              <p className="mt-1 text-pretty text-[12px] text-app-ink-muted">{t(c.how)}</p>
              {used.get(c.id) ? <p className="mt-1 text-[12px] text-app-ink-soft">{t("Used by {n}", { n: used.get(c.id) ?? 0 })}</p> : null}
              {!c.ready && settings && c.env.length ? (
                <a href={`${settings}?secret=${encodeURIComponent(c.env[0])}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[12px] underline underline-offset-2">
                  {t("Add the key")}
                </a>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
