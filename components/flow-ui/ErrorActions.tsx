"use client";

import { useTransition } from "react";

import { btnRow, useToast } from "@/apiway-kit/design-system";
import { dismissRun, retryRun } from "@/lib/flow-ui/actions";
import { t } from "@/lib/flow-ui/t";

export function ErrorActions({ runId, flowId }: { runId: string; flowId: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={btnRow}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await retryRun(runId, flowId);
            toast(r.ok ? t("Done — it went through.") : r.error, r.ok ? "success" : "error");
          })
        }
      >
        {t("Run again")}
      </button>
      <button type="button" className={btnRow} disabled={pending} onClick={() => start(() => dismissRun(runId))}>
        {t("Dismiss")}
      </button>
    </div>
  );
}
