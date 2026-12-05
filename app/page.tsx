import { redirect } from "next/navigation";

import { card, cardGrid, pageTitle, panelTitle } from "@/apiway-kit/design-system";
import { appConfig } from "@/app.config";
import { Shell } from "@/components/Shell";
import { APP_NAME } from "@/lib/app";
import { briefPlan } from "@/lib/brief-plan";
import { one } from "@/lib/db";
import { makeT } from "@/lib/i18n";
import { viewer } from "@/lib/viewer";

const t = makeT({
  ru: {
    "{name} is ready": "{name} готова",
    "Your agent is building this — the preview updates by itself.": "Ваш агент собирает это — превью обновляется само.",
    "Being built": "Собирается",
    "For: {who}": "Для кого: {who}",
    Status: "Статус",
    "Database connected": "База подключена",
    "Database not reachable": "База недоступна",
    "Signed in as {email}": "Вы вошли как {email}",
    "Open to everyone (no sign-in)": "Открыто всем (без входа)",
  },
});

async function databaseOk(): Promise<boolean> {
  try {
    return (await one<{ ok: number }>("select 1 as ok"))?.ok === 1;
  } catch {
    return false;
  }
}

export default async function Home() {
  if (appConfig.home && appConfig.home !== "/") redirect(appConfig.home);
  const [who, dbOk] = await Promise.all([viewer(), databaseOk()]);
  return (
    <Shell active="home">
      <h1 className={pageTitle}>{t("Home")}</h1>
      {briefPlan ? (
        <div className="mb-4">
          <p className="text-pretty text-[17px] font-medium leading-snug text-app-foreground">{briefPlan.purpose || APP_NAME}</p>
          {briefPlan.audience ? <p className="mt-1 text-[13px] text-app-ink-muted">{t("For: {who}", { who: briefPlan.audience })}</p> : null}
          <p className="mt-2 text-[13px] text-app-ink-muted">{t("Your agent is building this — the preview updates by itself.")}</p>
        </div>
      ) : null}
      <div className={cardGrid}>
        {briefPlan?.screens.length ? (
          briefPlan.screens.map((screen) => (
            <section key={screen} className={card}>
              <h2 className={panelTitle}>{screen}</h2>
              <p className="mt-2 flex items-center gap-2 text-[13px] text-app-ink-muted">
                <span className="h-2 w-2 animate-pulse rounded-full bg-app-ink-muted" aria-hidden="true" />
                {t("Being built")}
              </p>
            </section>
          ))
        ) : (
          <section className={card}>
            <h2 className={panelTitle}>{t("{name} is ready", { name: APP_NAME })}</h2>
            <p className="mt-2 text-pretty text-[13px] leading-relaxed text-app-ink-muted">{t("Your agent is building this — the preview updates by itself.")}</p>
          </section>
        )}
        <section className={card}>
          <h2 className={panelTitle}>{t("Status")}</h2>
          <ul className="mt-3 space-y-2 text-[13px]">
            <StatusRow ok={dbOk} label={dbOk ? t("Database connected") : t("Database not reachable")} />
            <StatusRow ok={!!who} label={who ? t("Signed in as {email}", { email: who.email }) : t("Open to everyone (no sign-in)")} />
          </ul>
        </section>
      </div>
    </Shell>
  );
}

function StatusRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <span
        className={"flex h-5 w-5 items-center justify-center rounded-full " + (ok ? "bg-app-ok" : "border border-app-rule")}
        aria-hidden="true"
      >
        {ok ? (
          <svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 10l4 4 8-8" />
          </svg>
        ) : null}
      </span>
      <span className="text-app-foreground">{label}</span>
    </li>
  );
}
