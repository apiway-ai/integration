import { AppWindow, Bell, Filter, Mail, Plug, Send, Sheet, Shuffle, Sparkles, Webhook, Workflow } from "lucide-react";

import { adapterDef } from "@/lib/flow-ui/catalog";

const ICONS = { webhook: Webhook, plug: Plug, apps: AppWindow, filter: Filter, shuffle: Shuffle, sparkles: Sparkles, sheet: Sheet, send: Send, mail: Mail, bell: Bell } as const;

/** A service's glyph on a soft tile (like Lead Transfer's integration icons) — by step type or by icon name. */
export function StepIcon({ type, icon, size = 32 }: { type?: string; icon?: string; size?: number }) {
  const name = (icon ?? (type ? adapterDef(type)?.icon : undefined)) as keyof typeof ICONS | undefined;
  const Glyph = (name && ICONS[name]) || Workflow;
  return (
    <span className="flex shrink-0 items-center justify-center rounded-[10px] bg-app-plane text-app-foreground" style={{ width: size, height: size }} aria-hidden="true">
      <Glyph size={Math.round(size * 0.5)} strokeWidth={1.75} />
    </span>
  );
}
