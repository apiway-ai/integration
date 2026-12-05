/**
 * /webhooks/flow/<automation id>?key=<its secret> — a service sends records here (JSON or a form). Open to
 * the internet, so the key is checked first; the answer comes at once and the work runs after it.
 */
import { timingSafeEqual } from "node:crypto";

import { after, NextResponse } from "next/server";

import { execute, recordsOf } from "@/lib/flow-ui/run";
import { getFlow } from "@/lib/flow-ui/store";

export const dynamic = "force-dynamic";

function sameKey(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await getFlow(id);
  const key = new URL(request.url).searchParams.get("key") ?? request.headers.get("x-flow-key") ?? "";
  if (!row || !sameKey(key, row.secret)) return NextResponse.json({ error: "Unknown automation or wrong key" }, { status: 404 });
  if (row.flow.source.type !== "webhook") return NextResponse.json({ error: "This automation does not start from a webhook" }, { status: 409 });
  if (!row.flow.enabled) return NextResponse.json({ error: "The automation is off" }, { status: 409 });
  const type = request.headers.get("content-type") ?? "";
  const body = type.includes("json")
    ? await request.json().catch(() => null)
    : Object.fromEntries((await request.formData().catch(() => new FormData())).entries());
  if (body === null) return NextResponse.json({ error: "Send JSON or a form" }, { status: 400 });
  const records = recordsOf(body);
  after(async () => {
    for (const r of records) await execute(row.flow, r).catch((e) => console.error("[flow-ui]", e));
  });
  return NextResponse.json({ accepted: records.length }, { status: 202 });
}
