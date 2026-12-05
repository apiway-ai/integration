# Automations (flow-ui)

The look and behaviour of Apiway's Lead Transfer, rewritten for any integration: "from here → through
these steps → to there". An automation is DATA (`flows.json` → the `flow_ui_flows` table), the screens
edit it, the engine runs it. The agent writes data and adapters — never a new screen per integration.

## Screens
- `/automations` — the list by folder: name, source → destinations as service glyphs, on / off switch,
  how many times it ran, the last error; ⋯ → move to folder, delete. "New automation" top right.
- `/automations/<id>` — the chain: **Source** → **stages** (filter · change fields · enrich with AI —
  any number, in order) → **destinations** (one or more). Every step: its kind, settings, "Which field
  goes where" (templates with `{{field}}`, chips of the test data's fields), **Test** (the source's
  test data: a stage shows the record after it, a destination really sends to that one only). Name,
  folder, on / off, "Tell me in Telegram when it fails". Recent runs below.
- `/automations/services` — each service: connected or not (secrets by NAME, never values; Apiway
  permissions), how to connect, how many automations use it.
- `/automations/errors` — failed runs: when, automation, step, reason, **Run again** (the same record;
  destinations that already got it are skipped), Dismiss.

## flows.json (what the agent writes)
```json
{ "version": 1, "flows": [{
  "id": "hubspot-deals", "rev": 1, "name": "Won deals → Telegram and the sheet", "folder": "Sales",
  "enabled": false, "notifyOnError": true, "notifyEmail": "owner@example.com",
  "source": { "id": "source", "type": "webhook", "settings": { "sample": "{\"title\":\"ACME\",\"amount\":1500}" } },
  "stages": [{ "id": "s1", "type": "filter", "settings": { "match": "all", "conditions": [{ "field": "amount", "op": "gt", "value": "1000" }] } }],
  "destinations": [
    { "id": "d1", "type": "telegram", "settings": { "chatId": "" }, "mapping": { "text": "Won: {{title}} — {{amount}}" } },
    { "id": "d2", "type": "sheets", "settings": { "spreadsheetId": "", "sheet": "Deals" }, "mapping": { "A": "{{title}}", "B": "{{amount}}" } }
  ] }] }
```
Schema: `lib/flow-ui/model.ts` (`Flow`). The file seeds the database once; **bump `rev`** when you change
a flow in the file — a higher rev replaces what the person edited, so do it only on their request.
Flows the person made on screen are never touched by the file. Always give the source a `sample`
(what one record looks like) — the Test buttons and the field chips use it.

Operators: `equals`, `not_equals`, `contains`, `gt`, `lt`, `exists`, `not_exists`. A template that is
exactly `{{field}}` keeps the value's type; an empty mapping sends the whole record.

## Steps out of the box (`lib/flow-ui/catalog.ts` — look, `lib/flow-ui/adapters.ts` — work)
- Sources: `webhook` (`POST /webhooks/flow/<id>?key=<secret>`, JSON or a form, an array = one run per
  item; the address is on the automation page), `connector` (a report of a service connected to
  Apiway via `apiway.connectors.read`, polled every 5 / 15 / 60 min, only NEW rows run — the first
  read just remembers), `app` (an event of another of the owner's apps — `apiway.apps.subscribe` on
  save, arrives at `/webhooks/apiway`).
- Stages: `filter`, `transform` (mapping adds / overwrites fields), `ai` (`apiway.ai.text`, prompt
  with `{{fields}}`, the answer into a field).
- Destinations: `webhook-out` (POST/PUT JSON), `sheets` (append a row — values in mapping order; key
  `GOOGLE_SERVICE_ACCOUNT_JSON`, share the sheet with the service account's email), `telegram`
  (`TELEGRAM_BOT_TOKEN`, chat id), `email` (`apiway.email.send`: to, subject, text), `notify` (a
  Telegram message to the owner), `app-call` (`apiway.apps.call` to another app's `/public/api`).

## A new service = a block (what the agent adds)
A block is one service's step, in two entries and nothing else:
1. `catalog.ts` → an `AdapterDef` (id, label, role, settings, targets, `env: ["MAILCHIMP_API_KEY"]`) and, for a
   new service, its line in `SERVICES` (label, icon, how to connect). `env` is all "Connected services" needs.
2. `adapters.ts` → `IMPL["mailchimp"] = { send: async (payload, { step }) => { … } }`, the key read from
   process.env on the server; throw an Error with a plain reason (the owner reads it in Errors).
3. Write the flow into `flows.json` with its `sample` output, so it runs on sample data.
4. Call `request_code_app_secret` for the key and go on — never wait for it.

**Write every block so it can be lifted into Apiway's shared library unchanged** (the owner's rule: each
integration built for one person becomes a block for the next): nothing of THIS person in the code — no ids,
addresses, list or channel names, field names of their data; all of that is `settings` and `mapping`. One block
does one thing in one service (`slack` posts a message; reading Slack is another block). The id is the service's
own name in lowercase (`slack`, `mailchimp`, `hubspot-contact`). Report the blocks you added with
`report_progress` (`done: true`, `built: [{ kind: "block", name: "slack", what, paths }]`) — they are reviewed and
added to the kit — and name them in the final message.

## Runs, errors, notifications
Each run is logged (`flow_ui_runs`: input, every step's result). A filter that says no = "filtered",
not an error. A failed stage stops the run; a failed destination does not stop the others. A failure
→ `apiway.notify` to the owner and, when the flow has `notifyEmail`, a letter there with the reason and the
link to Errors (at most once an hour per automation and error, if the automation has "Tell me" on) — and
`apiway.reportError` (the owner's "Fix" list).

## In code
`execute(flow, record)` (`lib/flow-ui/run.ts`) runs one record for real; `runFlow` (`engine.ts`) is the
pure engine. The report poller `startFlowPoller()` runs only where `runsBackgroundWork()` is true (the
template's `instrumentation.ts`). Every action starts with `requireOwner()`.

## Tables (migration 230)
`flow_ui_flows`, `flow_ui_runs`, `flow_ui_seen`.

## Env
`GOOGLE_SERVICE_ACCOUNT_JSON` (optional), `TELEGRAM_BOT_TOKEN` (optional).

## Without its keys

No key → the flow stays off and runs on its `sample`; the key is asked for with `request_code_app_secret` after the stand-in works.
