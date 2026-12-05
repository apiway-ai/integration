/**
 * What an automation IS — data, not code: `flows.json` (written by the agent) and the screens (edited by
 * the person) describe it in this shape, the engine (engine.ts) runs it. Imports only zod, so the browser,
 * the server and Apiway's tests all read the same contract.
 *
 *   source (webhook · a connector report · another app's event)
 *     → stages, any number, in order (filter · transform · AI enrich · your own)
 *     → destinations, one or more, each with its own field mapping (webhook · Google Sheets · Telegram ·
 *       email · a message to the owner · another app · your own)
 *
 * Mapping: `{ "<target field>": "<template>" }`, a template is text with `{{path.to.field}}` from the
 * record (`{{amount}}`, `{{contact.email}}`, `{{items.0.name}}`). A template that is exactly one
 * `{{field}}` keeps the value's type (a number stays a number). An empty mapping sends the whole record.
 */
import { z } from "zod";

export const Step = z.object({
  id: z.string().regex(/^[\w-]{1,40}$/),
  /** The adapter: "webhook", "filter", "telegram"… (catalog.ts), or one the agent added. */
  type: z.string().min(1).max(40),
  /** Shown instead of the adapter's name, when set. */
  name: z.string().max(80).optional(),
  settings: z.record(z.string(), z.unknown()).default({}),
  mapping: z.record(z.string(), z.string()).default({}),
});
export type Step = z.infer<typeof Step>;

export const Flow = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/),
  /** Bump it when YOU (the agent) change a flow in flows.json: a higher rev replaces what is in the app. */
  rev: z.number().int().min(1).default(1),
  name: z.string().min(1).max(120),
  folder: z.string().max(60).default(""),
  enabled: z.boolean().default(false),
  source: Step,
  stages: z.array(Step).default([]),
  destinations: z.array(Step).min(1),
  /** A Telegram message to the owner when a run fails (at most once an hour per error). */
  notifyOnError: z.boolean().default(true),
  /** A failed run also writes here (the owner named it in the brief); empty = Telegram only. */
  notifyEmail: z.string().max(254).default(""),
});
export type Flow = z.infer<typeof Flow>;
export type FlowInput = z.input<typeof Flow>;

export const FlowsFile = z.object({ version: z.number().int().default(1), flows: z.array(Flow).default([]) });

export type Rec = Record<string, unknown>;

export type Condition = { field: string; op: "equals" | "not_equals" | "contains" | "gt" | "lt" | "exists" | "not_exists"; value?: string };
export const OPS: Condition["op"][] = ["equals", "not_equals", "contains", "gt", "lt", "exists", "not_exists"];

/** `a.b.0.c` inside a record. */
export function getPath(record: unknown, path: string): unknown {
  let cur: unknown = record;
  for (const part of path.split(".").filter(Boolean)) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

const ONE = /^\{\{\s*([\w.$-]+)\s*\}\}$/;
const ANY = /\{\{\s*([\w.$-]+)\s*\}\}/g;

export function renderTemplate(template: string, record: Rec): unknown {
  const one = ONE.exec(template.trim());
  if (one) return getPath(record, one[1]);
  return template.replace(ANY, (_, path: string) => {
    const v = getPath(record, path);
    return v === undefined || v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  });
}

export function applyMapping(mapping: Record<string, string>, record: Rec): Rec {
  const entries = Object.entries(mapping).filter(([k]) => k.trim());
  if (!entries.length) return { ...record };
  return Object.fromEntries(entries.map(([target, tpl]) => [target, renderTemplate(tpl, record)]));
}

function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && String(v ?? "").trim() !== "" ? n : null;
}

export function conditionHolds(record: Rec, c: Condition): boolean {
  const v = getPath(record, c.field);
  const empty = v === undefined || v === null || v === "";
  switch (c.op) {
    case "exists":
      return !empty;
    case "not_exists":
      return empty;
    case "equals":
      return String(v ?? "").toLowerCase() === String(c.value ?? "").toLowerCase();
    case "not_equals":
      return String(v ?? "").toLowerCase() !== String(c.value ?? "").toLowerCase();
    case "contains":
      return String(typeof v === "object" ? JSON.stringify(v) : (v ?? "")).toLowerCase().includes(String(c.value ?? "").toLowerCase());
    case "gt":
    case "lt": {
      const a = num(v);
      const b = num(c.value);
      if (a === null || b === null) return false;
      return c.op === "gt" ? a > b : a < b;
    }
    default:
      return false;
  }
}

/** A filter step's settings: `{ match: "all" | "any", conditions: Condition[] }`. No conditions = pass. */
export function passesFilter(record: Rec, settings: Record<string, unknown>): boolean {
  const conditions = (Array.isArray(settings.conditions) ? settings.conditions : []) as Condition[];
  if (!conditions.length) return true;
  return settings.match === "any" ? conditions.some((c) => conditionHolds(record, c)) : conditions.every((c) => conditionHolds(record, c));
}

/** Every field path of a record (for the mapping editor's chips): `contact.email`, `items.0.name`… */
export function fieldPaths(record: unknown, prefix = "", depth = 0): string[] {
  if (record === null || typeof record !== "object" || depth > 3) return prefix ? [prefix] : [];
  const out: string[] = [];
  for (const [k, v] of Object.entries(record as Rec).slice(0, 60)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object") out.push(...fieldPaths(v, p, depth + 1));
    else out.push(p);
  }
  return out;
}

/** The source's test data (settings.sample, JSON text) as a record. */
export function sampleOf(flow: Pick<Flow, "source">): Rec {
  const raw = flow.source.settings.sample;
  if (typeof raw === "object" && raw !== null) return raw as Rec;
  try {
    const v = JSON.parse(String(raw ?? "{}"));
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : { value: v };
  } catch {
    return {};
  }
}
