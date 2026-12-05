"use client";

import { useState, useTransition } from "react";

import { btn, btnRow, card, input, label, Switch, useToast } from "@/apiway-kit/design-system";
import { StepCard } from "@/components/flow-ui/StepCard";
import { saveFlow, testStep } from "@/lib/flow-ui/actions";
import { adaptersFor, type Role } from "@/lib/flow-ui/catalog";
import { fieldPaths, sampleOf, type Flow, type Step } from "@/lib/flow-ui/model";
import { t } from "@/lib/flow-ui/t";

function Connector() {
  return <div className="mx-auto h-6 w-px bg-app-rule" aria-hidden="true" />;
}

function newId(role: Role, taken: string[]): string {
  const base = role === "stage" ? "s" : "d";
  let n = 1;
  while (taken.includes(`${base}${n}`)) n++;
  return `${base}${n}`;
}

/** Fields a step can use: the test data's, plus what earlier stages add (AI answers, changed fields). */
function fieldsBefore(flow: Flow, index: number): string[] {
  const out = new Set(fieldPaths(sampleOf(flow)));
  for (const s of flow.stages.slice(0, index)) {
    if (s.type === "ai" && s.settings.field) out.add(String(s.settings.field));
    if (s.type === "transform") for (const k of Object.keys(s.mapping)) if (k.trim()) out.add(k);
  }
  return [...out];
}

/**
 * The automation page (Lead Transfer's automation detail): a vertical chain Source → stages → destinations,
 * each step with its settings, field mapping and "Test". Saved as data — the same shape as flows.json.
 */
export function FlowEditor({ initial, webhookUrl }: { initial: Flow; webhookUrl: string }) {
  const [flow, setFlow] = useState<Flow>(initial);
  const [pending, start] = useTransition();
  const toast = useToast();
  const ids = [flow.source.id, ...flow.stages.map((s) => s.id), ...flow.destinations.map((d) => d.id)];

  const save = (next = flow) =>
    start(async () => {
      const r = await saveFlow(next);
      toast(r.ok ? t("Saved") : r.error, r.ok ? "success" : "error");
    });
  const setStage = (i: number, s: Step) => setFlow({ ...flow, stages: flow.stages.map((x, j) => (j === i ? s : x)) });
  const setDest = (i: number, s: Step) => setFlow({ ...flow, destinations: flow.destinations.map((x, j) => (j === i ? s : x)) });
  const add = (role: "stage" | "destination", type: string) => {
    const step: Step = { id: newId(role, ids), type, settings: type === "filter" ? { match: "all", conditions: [] } : {}, mapping: {} };
    setFlow(role === "stage" ? { ...flow, stages: [...flow.stages, step] } : { ...flow, destinations: [...flow.destinations, step] });
  };

  return (
    <div className="grid gap-4">
      <section className={card + " grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end"}>
        <div>
          <label className={label} htmlFor="flow-name">{t("Name")}</label>
          <input id="flow-name" value={flow.name} onChange={(e) => setFlow({ ...flow, name: e.target.value })} className={input} maxLength={120} />
        </div>
        <div>
          <label className={label} htmlFor="flow-folder">{t("Folder")}</label>
          <input id="flow-folder" value={flow.folder} onChange={(e) => setFlow({ ...flow, folder: e.target.value })} className={input} maxLength={60} />
        </div>
        <div className="flex h-10 items-center gap-2">
          <Switch
            on={flow.enabled}
            tone="ok"
            ariaLabel={flow.enabled ? t("On") : t("Off")}
            onToggle={(on) => {
              const next = { ...flow, enabled: on };
              setFlow(next);
              save(next);
            }}
          />
          <span className="text-[13px]">{flow.enabled ? t("On") : t("Off")}</span>
        </div>
        <label className="flex items-center gap-2 text-[13px] sm:col-span-3">
          <input type="checkbox" checked={flow.notifyOnError} onChange={(e) => setFlow({ ...flow, notifyOnError: e.target.checked })} className="h-4 w-4 accent-black" />
          {t("Tell me in Telegram when it fails")}
        </label>
        {flow.notifyOnError ? (
          <div className="sm:col-span-3">
            <label className={label} htmlFor="flow-fail-email">{t("And write to this email")}</label>
            <input id="flow-fail-email" type="email" value={flow.notifyEmail} onChange={(e) => setFlow({ ...flow, notifyEmail: e.target.value.trim() })} className={input} maxLength={254} placeholder="you@example.com" />
          </div>
        ) : null}
      </section>

      <div className="mx-auto grid w-full max-w-[760px]">
        <StepCard role="source" step={flow.source} fields={fieldsBefore(flow, 0)} webhookUrl={webhookUrl} onChange={(s) => setFlow({ ...flow, source: s })} onTest={() => testStep(flow, flow.source.id)} />
        {flow.stages.map((s, i) => (
          <div key={s.id} className="grid">
            <Connector />
            <StepCard role="stage" step={s} fields={fieldsBefore(flow, i)} onChange={(x) => setStage(i, x)} onRemove={() => setFlow({ ...flow, stages: flow.stages.filter((_, j) => j !== i) })} onTest={() => testStep(flow, s.id)} />
          </div>
        ))}
        <Connector />
        <div className="flex flex-wrap justify-center gap-2">
          {adaptersFor("stage").map((a) => (
            <button key={a.id} type="button" className={btnRow} onClick={() => add("stage", a.id)}>
              + {t(a.label)}
            </button>
          ))}
        </div>
        {flow.destinations.map((d, i) => (
          <div key={d.id} className="grid">
            <Connector />
            <StepCard
              role="destination"
              step={d}
              fields={fieldsBefore(flow, flow.stages.length)}
              onChange={(x) => setDest(i, x)}
              onRemove={flow.destinations.length > 1 ? () => setFlow({ ...flow, destinations: flow.destinations.filter((_, j) => j !== i) }) : undefined}
              onTest={() => testStep(flow, d.id)}
            />
          </div>
        ))}
        <Connector />
        <div className="flex justify-center">
          <button type="button" className={btnRow} onClick={() => add("destination", "notify")}>
            + {t("Add a destination")}
          </button>
        </div>
      </div>

      <div className="sticky bottom-[calc(88px+env(safe-area-inset-bottom))] flex justify-end lg:bottom-6">
        <button type="button" className={btn} disabled={pending} onClick={() => save()}>
          {t("Save")}
        </button>
      </div>
    </div>
  );
}
