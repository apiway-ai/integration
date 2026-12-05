/**
 * The work behind each step (catalog.ts says how it looks). Server only: keys are read from process.env
 * here and never leave the server. Emails, AI and messages to the owner go through the Apiway SDK.
 *
 * A NEW SERVICE: `IMPL["mailchimp"] = { send: async (payload, { step }) => { … fetch with its key from Secrets (MAILCHIMP_API_KEY) … } }`
 * plus its entry in catalog.ts. Throw an Error with a plain reason — it is what the owner reads in "Errors".
 */
import { createSign } from "node:crypto";

import { apiway } from "@/apiway-kit/sdk";

import { BUILT_IN_STAGES, type StepImpl } from "./engine";
import { renderTemplate } from "./model";

const text = (v: unknown) => (v === undefined || v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
const setting = (s: Record<string, unknown>, k: string) => String(s[k] ?? "").trim();

// Google Sheets through a service account: a signed JWT → an access token (cached ~50 minutes).
const g = globalThis as unknown as { __sheetsToken?: { token: string; until: number } };

async function sheetsToken(): Promise<string> {
  if (g.__sheetsToken && g.__sheetsToken.until > Date.now()) return g.__sheetsToken.token;
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("Google Sheets is not connected: add GOOGLE_SERVICE_ACCOUNT_JSON in Secrets.");
  let key: { client_email?: string; private_key?: string };
  try {
    key = JSON.parse(raw);
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not the JSON key file from Google Cloud.");
  }
  if (!key.client_email || !key.private_key) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON has no client_email / private_key.");
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: key.client_email, scope: "https://www.googleapis.com/auth/spreadsheets", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key.private_key).toString("base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; error_description?: string };
  if (!r.ok || !j.access_token) throw new Error(`Google refused the service account: ${j.error_description ?? r.status}`);
  g.__sheetsToken = { token: j.access_token, until: Date.now() + 50 * 60_000 };
  return j.access_token;
}

export const IMPL: Record<string, StepImpl> = {
  ...BUILT_IN_STAGES,

  ai: {
    async stage(record, { step }) {
      const prompt = text(renderTemplate(setting(step.settings, "prompt"), record));
      if (!prompt) throw new Error("The AI step has no question.");
      const answer = await apiway.ai.text({ prompt, maxTokens: 400 });
      return { ...record, [setting(step.settings, "field") || "ai"]: answer.trim() };
    },
  },

  "webhook-out": {
    async send(payload, { step }) {
      const url = setting(step.settings, "url");
      if (!/^https?:\/\//.test(url)) throw new Error("The webhook has no address.");
      const r = await fetch(url, { method: setting(step.settings, "method") === "PUT" ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`The webhook answered ${r.status}.`);
      return `HTTP ${r.status}`;
    },
  },

  sheets: {
    async send(payload, { step }) {
      const id = setting(step.settings, "spreadsheetId");
      if (!id) throw new Error("No spreadsheet ID.");
      const range = `${setting(step.settings, "sheet") || "Sheet1"}!A1`;
      const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
        method: "POST",
        headers: { authorization: `Bearer ${await sheetsToken()}`, "content-type": "application/json" },
        body: JSON.stringify({ values: [Object.values(payload).map(text)] }),
      });
      if (r.status === 403 || r.status === 404) throw new Error("Google Sheets: no access — share the sheet with the service account's email (Editor).");
      if (!r.ok) throw new Error(`Google Sheets answered ${r.status}.`);
      const j = (await r.json().catch(() => ({}))) as { updates?: { updatedRange?: string } };
      return j.updates?.updatedRange ?? "row added";
    },
  },

  telegram: {
    async send(payload, { step }) {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (!token) throw new Error("Telegram is not connected: add TELEGRAM_BOT_TOKEN in Secrets.");
      const chat = setting(step.settings, "chatId");
      if (!chat) throw new Error("No Telegram chat ID.");
      const body = text(payload.text) || JSON.stringify(payload, null, 2);
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text: body.slice(0, 4000) }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: { message_id?: number } };
      if (!j.ok) throw new Error(`Telegram: ${j.description ?? r.status}`);
      return `message ${j.result?.message_id ?? ""}`.trim();
    },
  },

  email: {
    async send(payload) {
      const to = text(payload.to).trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error("The email has no valid recipient (field “to”).");
      const r = await apiway.email.send({ to, subject: text(payload.subject) || "—", text: text(payload.text) });
      return r.messageId;
    },
  },

  notify: {
    async send(payload) {
      const r = await apiway.notify({ title: text(payload.title) || "Automation", text: text(payload.text) });
      if (!r.delivered) throw new Error(`Not delivered: ${r.reason ?? "Telegram notifications are off in Apiway."}`);
    },
  },

  "app-call": {
    async send(payload, { step }) {
      const app = setting(step.settings, "app");
      const path = setting(step.settings, "path") || "/";
      if (!app) throw new Error("No app chosen.");
      const r = await apiway.apps.call(app, { method: "POST", path, body: payload });
      if (r.status >= 400) throw new Error(`${app} answered ${r.status}.`);
      return `${app} ${r.status}`;
    },
  },
};

/** Is this service ready? Secrets by name (never their values), Apiway permissions by scope. */
export async function serviceReady(env: string[] | undefined, scope: string | undefined): Promise<boolean> {
  // Only names a catalogue entry declares reach here (ADAPTERS[].env) — never a name from a request.
  if (env?.some((name) => !process.env[name])) return false;
  if (scope) return apiway.available(scope as Parameters<typeof apiway.available>[0]);
  return true;
}

