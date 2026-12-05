/**
 * What each kind of step looks like on screen: its name, where it may stand, its settings and the fields it
 * receives. Browser-safe (no secrets, no network). The work is in adapters.ts.
 *
 * A NEW SERVICE (Mailchimp, HubSpot writes, Slack…): add its entry here AND its `send` / `stage` in
 * adapters.ts; its key goes to Secrets and into `env` below, so "Connected services" shows whether it is set.
 */
export type Role = "source" | "stage" | "destination";

export type SettingField = {
  key: string;
  label: string;
  type: "text" | "textarea" | "select" | "json";
  options?: { value: string; label: string }[];
  placeholder?: string;
  hint?: string;
};

export type AdapterDef = {
  id: string;
  label: string;
  /** The service it belongs to on "Connected services". */
  service: string;
  role: Role;
  settings: SettingField[];
  /**
   * The payload's fields for the mapping editor: a fixed list (Telegram: text), or "free" — any names
   * (a webhook's JSON keys, a sheet's columns in order). Stages with a mapping (transform) are "free" too.
   */
  targets?: string[] | "free";
  /** What must be connected: secrets (env names) or an Apiway permission. */
  env?: string[];
  scope?: string;
  /** The glyph (StepIcon.tsx). */
  icon: string;
};

export const SERVICES: Record<string, { label: string; icon: string; how: string }> = {
  webhook: { label: "Webhooks", icon: "webhook", how: "Nothing to connect: each automation has its own address." },
  connectors: { label: "Services connected to Apiway", icon: "plug", how: "HubSpot, Pipedrive, Google Analytics… — connect them in Apiway, no keys here." },
  apps: { label: "Your other Apiway apps", icon: "apps", how: "Apiway asks you once to allow links with your other apps." },
  sheets: { label: "Google Sheets", icon: "sheet", how: "A Google service account key in Secrets (GOOGLE_SERVICE_ACCOUNT_JSON); share the sheet with its email." },
  telegram: { label: "Telegram bot", icon: "send", how: "A bot token from @BotFather in Secrets (TELEGRAM_BOT_TOKEN); add the bot to the chat." },
  email: { label: "Email", icon: "mail", how: "Sent from your Apiway sending domain — nothing to connect." },
  notify: { label: "Messages to you", icon: "bell", how: "Apiway's Telegram notifications to you — nothing to connect." },
  ai: { label: "AI", icon: "sparkles", how: "Apiway's AI, billed to your credits — nothing to connect." },
  logic: { label: "Filters and fields", icon: "filter", how: "Built in." },
};

const sample: SettingField = { key: "sample", label: "Test data (JSON)", type: "json", hint: "What one record looks like — the “Test” buttons use it." };

export const ADAPTERS: AdapterDef[] = [
  // Sources
  { id: "webhook", label: "Webhook", service: "webhook", role: "source", icon: "webhook", settings: [sample] },
  {
    id: "connector",
    label: "Report from a connected service",
    service: "connectors",
    role: "source",
    icon: "plug",
    scope: "connectors.read",
    settings: [
      { key: "connector", label: "Service", type: "text", placeholder: "hubspot" },
      { key: "report", label: "Report", type: "text", placeholder: "deals" },
      {
        key: "every",
        label: "Check every",
        type: "select",
        options: [
          { value: "5", label: "5 minutes" },
          { value: "15", label: "15 minutes" },
          { value: "60", label: "1 hour" },
        ],
      },
      sample,
    ],
  },
  {
    id: "app",
    label: "Event in another of your apps",
    service: "apps",
    role: "source",
    icon: "apps",
    scope: "apps.connect",
    settings: [
      { key: "app", label: "App (its slug)", type: "text", placeholder: "crm" },
      { key: "event", label: "Event", type: "text", placeholder: "deal.won" },
      sample,
    ],
  },
  // Stages
  { id: "filter", label: "Filter", service: "logic", role: "stage", icon: "filter", settings: [] },
  { id: "transform", label: "Change fields", service: "logic", role: "stage", icon: "shuffle", settings: [], targets: "free" },
  {
    id: "ai",
    label: "Enrich with AI",
    service: "ai",
    role: "stage",
    icon: "sparkles",
    scope: "ai.text",
    settings: [
      { key: "prompt", label: "What to ask", type: "textarea", placeholder: "Classify this lead as hot, warm or cold: {{message}}. Answer with one word." },
      { key: "field", label: "Put the answer into the field", type: "text", placeholder: "temperature" },
    ],
  },
  // Destinations
  {
    id: "webhook-out",
    label: "Send to a webhook",
    service: "webhook",
    role: "destination",
    icon: "webhook",
    targets: "free",
    settings: [
      { key: "url", label: "Address", type: "text", placeholder: "https://…" },
      {
        key: "method",
        label: "Method",
        type: "select",
        options: [
          { value: "POST", label: "POST" },
          { value: "PUT", label: "PUT" },
        ],
      },
    ],
  },
  {
    id: "sheets",
    label: "Add a row to Google Sheets",
    service: "sheets",
    role: "destination",
    icon: "sheet",
    targets: "free",
    env: ["GOOGLE_SERVICE_ACCOUNT_JSON"],
    settings: [
      { key: "spreadsheetId", label: "Spreadsheet ID", type: "text", hint: "From its address: docs.google.com/spreadsheets/d/<ID>/edit" },
      { key: "sheet", label: "Sheet", type: "text", placeholder: "Sheet1" },
    ],
  },
  {
    id: "telegram",
    label: "Telegram message",
    service: "telegram",
    role: "destination",
    icon: "send",
    targets: ["text"],
    env: ["TELEGRAM_BOT_TOKEN"],
    settings: [{ key: "chatId", label: "Chat ID", type: "text", hint: "Add the bot to the chat; @userinfobot shows a chat's ID." }],
  },
  { id: "email", label: "Email", service: "email", role: "destination", icon: "mail", targets: ["to", "subject", "text"], scope: "email.send", settings: [] },
  { id: "notify", label: "Message to me", service: "notify", role: "destination", icon: "bell", targets: ["title", "text"], scope: "notify", settings: [] },
  {
    id: "app-call",
    label: "Send to another of your apps",
    service: "apps",
    role: "destination",
    icon: "apps",
    targets: "free",
    scope: "apps.connect",
    settings: [
      { key: "app", label: "App (its slug)", type: "text", placeholder: "crm" },
      { key: "path", label: "Its API path", type: "text", placeholder: "/contacts" },
    ],
  },
];

export function adapterDef(id: string): AdapterDef | undefined {
  return ADAPTERS.find((a) => a.id === id);
}

export function adaptersFor(role: Role): AdapterDef[] {
  return ADAPTERS.filter((a) => a.role === role);
}
