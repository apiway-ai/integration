"use client";

import Link from "next/link";
import { useState } from "react";

import { btn, btnGhost, card, ConfirmDialog, Dialog, dialogLabel, input, RowMenu, Switch, useToast } from "@/apiway-kit/design-system";
import { StepIcon } from "@/components/flow-ui/StepIcon";
import { deleteFlow, moveFlow, setFlowEnabled } from "@/lib/flow-ui/actions";
import { t } from "@/lib/flow-ui/t";

export type FlowListRow = { id: string; name: string; folder: string; enabled: boolean; source: string; destinations: string[]; runs: number; lastError: string | null };

/** Automations by folder: name, source → destinations as service glyphs, switch, runs, the last error. */
export function FlowList({ rows }: { rows: FlowListRow[] }) {
  const [moving, setMoving] = useState<FlowListRow | null>(null);
  const [folder, setFolder] = useState("");
  const [removing, setRemoving] = useState<FlowListRow | null>(null);
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(rows.map((r) => [r.id, r.enabled])));
  const toast = useToast();

  if (!rows.length) return <p className={card + " text-[13px] text-app-ink-muted"}>{t("No automations yet.")}</p>;
  const folders = [...new Set(rows.map((r) => r.folder))].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));

  return (
    <>
      <div className="grid gap-4">
        {folders.map((f) => (
          <details key={f || "-"} open className="group">
            <summary className="mb-2 flex cursor-pointer list-none items-center gap-2 text-[13px] text-app-ink-muted">
              <svg className="transition-transform group-open:rotate-90" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="m9 6 6 6-6 6" />
              </svg>
              {f || t("No folder")} · {rows.filter((r) => r.folder === f).length}
            </summary>
            <ul className="grid gap-3">
              {rows
                .filter((r) => r.folder === f)
                .map((r) => (
                  <li key={r.id} className={card + " flex items-center gap-4"}>
                    <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
                      <StepIcon type={r.source} />
                      <span className="text-app-ink-soft">→</span>
                      {r.destinations.slice(0, 4).map((d, i) => (
                        <StepIcon key={i} type={d} />
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link href={`/automations/${r.id}`} className="block truncate text-[14px] font-medium text-app-foreground hover:underline">
                        {r.name}
                      </Link>
                      <p className="mt-0.5 text-[12px] text-app-ink-muted">{t("Ran {n} times", { n: r.runs })}</p>
                      {r.lastError ? <p className="mt-0.5 truncate text-[12px] text-app-danger-soft">{t("Last error: {error}", { error: r.lastError })}</p> : null}
                    </div>
                    <Switch
                      on={!!on[r.id]}
                      ariaLabel={r.name}
                      onToggle={(next) => {
                        setOn((s) => ({ ...s, [r.id]: next }));
                        void setFlowEnabled(r.id, next).then((res) => {
                          if (!res.ok) {
                            setOn((s) => ({ ...s, [r.id]: !next }));
                            toast(res.error, "error");
                          }
                        });
                      }}
                    />
                    <RowMenu
                      items={[
                        {
                          label: t("Move to folder"),
                          onSelect: () => {
                            setFolder(r.folder);
                            setMoving(r);
                          },
                        },
                        { label: t("Delete"), danger: true, onSelect: () => setRemoving(r) },
                      ]}
                    />
                  </li>
                ))}
            </ul>
          </details>
        ))}
      </div>
      <Dialog
        open={!!moving}
        title={t("Move to folder")}
        size="question"
        onClose={() => setMoving(null)}
        footer={
          <>
            <button type="button" className={btnGhost} onClick={() => setMoving(null)}>{t("Cancel")}</button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                if (moving) void moveFlow(moving.id, folder);
                setMoving(null);
              }}
            >
              {t("Save")}
            </button>
          </>
        }
      >
        <label className={dialogLabel} htmlFor="folder">{t("Folder name")}</label>
        <input id="folder" value={folder} onChange={(e) => setFolder(e.target.value)} list="flow-folders" className={input} />
        <datalist id="flow-folders">
          {folders.filter(Boolean).map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
      </Dialog>
      <ConfirmDialog
        open={!!removing}
        title={t("Delete this automation?")}
        description={t("It stops running. Its log stays.")}
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) void deleteFlow(removing.id);
          setRemoving(null);
        }}
      />
    </>
  );
}
