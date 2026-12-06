# Connect two services: when something happens in one, do something in another

A ready app for your own automations: "when a deal is won in my CRM, send me a Telegram message and add a row to
the sheet". Every automation is a chain you can see, switch on and off, test and fix with the mouse — and your AI
agent writes new ones from plain words.

**Run it:**

```bash
npm install && npm run dev
```

Open http://localhost:3000. No account, no keys, no database to set up — it uses a built-in database in `.data/`.
With Docker and Postgres instead: `docker compose up`.

**Put it online:**

```bash
npx -y apiway deploy
```

Publish anywhere. Easiest: the command above — hosting, a database and an address in a minute, free to start.
No account yet: `npx -y apiway deploy --anonymous`.

## What is inside

- **Automations** — source → steps (filter, change fields, enrich with AI) → one or more destinations.
- **Which field goes where** — map fields with `{{field}}`, see them on the test record.
- **Test** — every step shows the record after it; a destination really sends to that one only.
- **Services** — what is connected and how to connect the rest; keys by name, never shown.
- **Errors** — every failed run with the reason and **Run again**, and a message to you when one fails.
- Webhooks in, Telegram, email, Google Sheets and any HTTP API out.

## Make it yours

Tell your agent what should happen when — it writes the automation into `flows.json` and an adapter for any new
service. Keys go in `.env`, never in the code.

## On Apiway

Run on Apiway, it also gets the services you connected to Apiway, your other Apiway apps as sources and
destinations, AI steps and failure alerts. Without Apiway those parts stay quietly off and the rest works the same.

Before a self-hosted copy is reachable from the internet, set `APP_PASSWORD` (and `APP_USER`, default `admin`).
Webhooks (`/webhooks/*`) stay open on purpose.

## Your agent and Apiway

The folder carries the Apiway MCP config for Claude Code, Cursor, VS Code / Copilot, Codex, Gemini CLI, Qwen Code,
Roo Code, Kilo Code, Kiro, Zed, Continue, OpenCode and Crush — open it and allow `apiway`. Any other agent: see
`AGENTS.md` → «Connect Apiway to your agent».

## Hosting on Apiway

Hosting, a Postgres database, an address and your own domain in one command, free to start:
https://apiway.ai/go/template/integration

## Self-hosting

- Set `DATABASE_URL` to your Postgres (required in production); migrations run by themselves on start.
- The server listens on `PORT` (3000). `Dockerfile` and `docker-compose.yml` included.
- AI, email and SMS features run through Apiway; without it they stay quietly off and the rest works the same.

License: MIT.
