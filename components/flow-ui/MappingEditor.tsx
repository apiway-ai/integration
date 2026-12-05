"use client";

import { useState } from "react";

import { btnRow, iconButton, input, label } from "@/apiway-kit/design-system";
import { t } from "@/lib/flow-ui/t";

/**
 * "Which field goes where" (Lead Transfer's field template editor): each target field gets a template —
 * text with {{fields}} of the record. Click a chip to put a field into the row you were typing in.
 */
export function MappingEditor({ targets, mapping, fields, onChange }: { targets: string[] | "free"; mapping: Record<string, string>; fields: string[]; onChange: (m: Record<string, string>) => void }) {
  const fixed = targets !== "free";
  const rows: [string, string][] = fixed ? targets.map((k) => [k, mapping[k] ?? ""]) : Object.entries(mapping);
  const [focus, setFocus] = useState<number | null>(null);

  const setRow = (i: number, key: string, value: string) => {
    const next = rows.map((r, j) => (j === i ? ([key, value] as [string, string]) : r));
    onChange(Object.fromEntries(next.filter(([k], j) => k.trim() || j === i)));
  };
  const insert = (path: string) => {
    const i = focus ?? rows.length - 1;
    if (i < 0) return onChange({ ...mapping, [path.split(".").at(-1) ?? path]: `{{${path}}}` });
    const [k, v] = rows[i];
    setRow(i, k, `${v}{{${path}}}`);
  };

  return (
    <div className="grid gap-2">
      <span className={label}>{t("Which field goes where")}</span>
      {!rows.length ? <p className="text-[12px] text-app-ink-soft">{t("Empty — the whole record is sent.")}</p> : null}
      {rows.map(([k, v], i) => (
        <div key={fixed ? k : i} className="flex items-center gap-2">
          {fixed ? (
            <span className="w-24 shrink-0 text-[12px] text-app-ink-muted">{k}</span>
          ) : (
            <input aria-label={t("Field")} placeholder={t("Field")} value={k} onChange={(e) => setRow(i, e.target.value, v)} className={input + " w-36 shrink-0"} />
          )}
          <span className="text-app-ink-soft" aria-hidden="true">←</span>
          <input aria-label={t("Value")} placeholder="{{field}}" value={v} onFocus={() => setFocus(i)} onChange={(e) => setRow(i, k, e.target.value)} className={input} />
          {!fixed ? (
            <button type="button" aria-label={t("Remove")} className={iconButton} onClick={() => onChange(Object.fromEntries(rows.filter((_, j) => j !== i)))}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          ) : null}
        </div>
      ))}
      {!fixed ? (
        <div>
          <button type="button" className={btnRow} onClick={() => onChange({ ...mapping, [`field${rows.length + 1}`]: "" })}>{t("Add a field")}</button>
        </div>
      ) : null}
      {fields.length ? (
        <div className="mt-1">
          <p className="mb-1.5 text-[12px] text-app-ink-soft">{t("Fields of the test data — click to insert:")}</p>
          <div className="flex flex-wrap gap-1.5">
            {fields.map((f) => (
              <button key={f} type="button" onClick={() => insert(f)} className="rounded-full bg-app-plane px-2.5 py-1 font-mono text-[11px] text-app-foreground hover:bg-app-edge">
                {f}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
