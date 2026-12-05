-- Automations (the flow-ui module): flows seeded from flows.json and edited on screen, every run, and
-- what a polled report already delivered. Only adds; safe to re-run.
create table if not exists flow_ui_flows (
  id text primary key,
  doc jsonb not null,
  -- The flows.json `rev` this row was last taken from (0 = made on screen).
  file_rev integer not null default 0,
  -- The key in this flow's webhook address.
  secret text not null,
  runs integer not null default 0,
  last_run_at timestamptz,
  last_error text,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists flow_ui_runs (
  id bigserial primary key,
  flow_id text not null,
  status text not null,
  input jsonb,
  steps jsonb,
  error text,
  failed_step text,
  retry_of bigint,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists flow_ui_runs_flow_idx on flow_ui_runs (flow_id, created_at desc);
create index if not exists flow_ui_runs_open_idx on flow_ui_runs (created_at desc) where status = 'failed' and not resolved;

create table if not exists flow_ui_seen (
  flow_id text not null,
  key text not null,
  created_at timestamptz not null default now(),
  primary key (flow_id, key)
);
