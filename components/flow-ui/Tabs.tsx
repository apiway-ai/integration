import Link from "next/link";

import { tabItem, tabOff, tabOn, tabTrack } from "@/apiway-kit/design-system";
import { t } from "@/lib/flow-ui/t";

/** Automations · Connected services · Errors — the three tabs of Lead Transfer. */
export function FlowTabs({ active, errors }: { active: "list" | "services" | "errors"; errors: number }) {
  const tabs = [
    { key: "list", href: "/automations", label: t("Automations") },
    { key: "services", href: "/automations/services", label: t("Connected services") },
    { key: "errors", href: "/automations/errors", label: errors ? `${t("Errors")} · ${errors}` : t("Errors") },
  ] as const;
  return (
    <nav className={tabTrack + " mb-4 max-w-[560px]"} aria-label={t("Automations")}>
      {tabs.map((tab) => (
        <Link key={tab.key} href={tab.href} aria-current={active === tab.key ? "page" : undefined} className={tabItem + " text-center " + (active === tab.key ? tabOn : tabOff)}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
