"use client";

import { useState } from "react";

import { btnRow, card, iconButton, input, label, Select, StatusPill, textarea } from "@/apiway-kit/design-system";
import { FilterEditor } from "@/components/flow-ui/FilterEditor";
import { MappingEditor } from "@/components/flow-ui/MappingEditor";
import { StepIcon } from "@/components/flow-ui/StepIcon";
import type { TestResult } from "@/lib/flow-ui/actions";
import { adapterDef, adaptersFor, type Role } from "@/lib/flow-ui/catalog";
import type { Step } from "@/lib/flow-ui/model";
import { t } from "@/lib/flow-ui/t";

const ROLE_LABEL: Record<Role, string> = { source: "Source", stage: "Stage", destination: "Destination" };

/** One step of the chain (Lead Transfer's collapsible step): its kind, settings, field mapping and "Test". */
export function StepCard({
  role,
  step,
  fields,
  webhookUrl,
  onChange,
  onRemove,
  onTest,
}: {
  role: Role;
  step: Step;
  fields: string[];
  webhookUrl?: string;
  onChange: (s: Step) => void;
  onRemove?: () => void;
  onTest: () => Promise<TestResult>;
}) {
  const [open, setOpen] = useState(role !== "source" || !step.settings.sample);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const def = adapterDef(step.type);
  const set = (key: string, value: unknown) => onChange({ ...step, settings: { ...step.settings, [key]: value } });

  const verdict = (() => {
    if (!result) return null;
    if (result.status === "failed") return <StatusPill tone="danger" size="row">{t("Failed")}</StatusPill>;
    if (role === "stage") return result.status === "filtered" ? <StatusPill tone="warn" size="row">{t("Stopped by the filter")}</StatusPill> : <StatusPill tone="ok" size="row">{t("Passed the filter")}</StatusPill>;
    if (role === "destination") return <StatusPill tone="ok" size="row">{t("Sent")}</StatusPill>;
    return <StatusPill tone="ok" size="row">{t("Test result")}</StatusPill>;
  })();

  return (
    <section className={card + " w-full"}>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={open}>
          <StepIcon type={step.type} size={36} />
          <span className="min-w-0">
            <span className="block text-[12px] text-app-ink-muted">{t(ROLE_LABEL[role])}</span>
            <span className="block truncate text-[14px] font-medium">{step.name || (def ? t(def.label) : step.type)}</span>
          </span>
        </button>
        {verdict}
        {onRemove ? (
          <button type="button" aria-label={t("Remove")} className={iconButton} onClick={onRemove}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="mt-4 grid gap-4">
          <div className="max-w-[320px]">
            <span className={label}>{t("Step type")}</span>
            <Select
              value={step.type}
              onChange={(v) => onChange({ ...step, type: v, settings: v === step.type ? step.settings : { sample: step.settings.sample }, mapping: {} })}
              ariaLabel={t("Step type")}
              options={[...adaptersFor(role).map((a) => ({ value: a.id, label: t(a.label) })), ...(def ? [] : [{ value: step.type, label: step.type }])]}
            />
          </div>

          {step.type === "webhook" && role === "source" && webhookUrl ? (
            <div>
              <span className={label}>{t("Webhook address")}</span>
              <code className="block break-all rounded-[12px] bg-app-plane px-3 py-2 text-[12px]">{webhookUrl}</code>
              <p className="mt-1 text-[12px] text-app-ink-soft">{t("Send JSON or a form here with POST. The key in the address is the password — keep it private.")}</p>
            </div>
          ) : null}

          {(def?.settings ?? []).map((f) => (
            <div key={f.key}>
              <label className={label} htmlFor={`${step.id}-${f.key}`}>{t(f.label)}</label>
              {f.type === "select" ? (
                <div className="max-w-[320px]">
                  <Select value={String(step.settings[f.key] ?? f.options?.[0]?.value ?? "")} onChange={(v) => set(f.key, v)} ariaLabel={t(f.label)} options={(f.options ?? []).map((o) => ({ value: o.value, label: t(o.label) }))} />
                </div>
              ) : f.type === "textarea" || f.type === "json" ? (
                <textarea id={`${step.id}-${f.key}`} value={String(step.settings[f.key] ?? "")} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} className={textarea + (f.type === "json" ? " font-mono" : "")} />
              ) : (
                <input id={`${step.id}-${f.key}`} value={String(step.settings[f.key] ?? "")} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} className={input} />
              )}
              {f.hint ? <p className="mt-1 text-[12px] text-app-ink-soft">{t(f.hint)}</p> : null}
            </div>
          ))}

          {step.type === "filter" ? <FilterEditor settings={step.settings} fields={fields} onChange={(s) => onChange({ ...step, settings: s })} /> : null}
          {def?.targets ? <MappingEditor targets={def.targets} mapping={step.mapping} fields={fields} onChange={(m) => onChange({ ...step, mapping: m })} /> : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={btnRow}
              disabled={testing}
              onClick={async () => {
                setTesting(true);
                setResult(await onTest().catch((e) => ({ status: "failed" as const, record: {}, steps: [], error: String(e) })));
                setTesting(false);
              }}
            >
              {t("Test")}
            </button>
            {result?.error ? <span className="text-pretty text-[12px] text-app-danger-soft">{result.error}</span> : null}
          </div>
          {result && !result.error ? (
            <pre className="max-h-64 overflow-auto rounded-[12px] bg-app-plane p-3 text-[11px] leading-4">
              {JSON.stringify(role === "destination" ? (result.steps.find((s) => s.stepId === step.id)?.output ?? result.record) : result.record, null, 2)}
            </pre>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
