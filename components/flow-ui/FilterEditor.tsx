"use client";

import { btnRow, iconButton, input, Select } from "@/apiway-kit/design-system";
import { OPS, type Condition } from "@/lib/flow-ui/model";
import { t } from "@/lib/flow-ui/t";

const OP_LABEL: Record<Condition["op"], string> = {
  equals: "equals",
  not_equals: "not equals",
  contains: "contains",
  gt: "greater than",
  lt: "less than",
  exists: "is filled",
  not_exists: "is empty",
};

/** A filter step: all / any of the conditions "field · operator · value" — a record that fails stops here. */
export function FilterEditor({ settings, fields, onChange }: { settings: Record<string, unknown>; fields: string[]; onChange: (s: Record<string, unknown>) => void }) {
  const conditions = (Array.isArray(settings.conditions) ? settings.conditions : []) as Condition[];
  const match = settings.match === "any" ? "any" : "all";
  const set = (next: Condition[]) => onChange({ ...settings, match, conditions: next });
  return (
    <div className="grid gap-2">
      <div className="max-w-[220px]">
        <Select value={match} onChange={(v) => onChange({ ...settings, match: v, conditions })} ariaLabel={t("All conditions")} options={[{ value: "all", label: t("All conditions") }, { value: "any", label: t("Any condition") }]} />
      </div>
      {!conditions.length ? <p className="text-[12px] text-app-ink-soft">{t("No conditions — everything passes.")}</p> : null}
      {conditions.map((c, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[1fr_160px_1fr_auto]">
          <input aria-label={t("Field")} placeholder={t("Field")} value={c.field} list="flow-fields" onChange={(e) => set(conditions.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)))} className={input} />
          <div className="order-3 sm:order-none">
            <Select value={c.op} onChange={(v) => set(conditions.map((x, j) => (j === i ? { ...x, op: v as Condition["op"] } : x)))} ariaLabel={t("Field")} options={OPS.map((o) => ({ value: o, label: t(OP_LABEL[o]) }))} />
          </div>
          {c.op === "exists" || c.op === "not_exists" ? (
            <span className="hidden sm:block" />
          ) : (
            <input aria-label={t("Value")} placeholder={t("Value")} value={c.value ?? ""} onChange={(e) => set(conditions.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} className={input + " order-4 sm:order-none"} />
          )}
          <button type="button" aria-label={t("Remove")} className={iconButton} onClick={() => set(conditions.filter((_, j) => j !== i))}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      ))}
      <datalist id="flow-fields">
        {fields.map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>
      <div>
        <button type="button" className={btnRow} onClick={() => set([...conditions, { field: fields[0] ?? "", op: "equals", value: "" }])}>{t("Add a condition")}</button>
      </div>
    </div>
  );
}
