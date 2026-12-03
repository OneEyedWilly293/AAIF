import { NextResponse } from "next/server";
import { listCases, saveCase } from "@/lib/crm";
import { resolveLists } from "@/lib/lists";
import { validateConfirmed } from "@/lib/routing";
import type { ProviderMode, SupportCase } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await listCases());
}

interface SaveBody {
  case: SupportCase;
  aiProposal: SupportCase;
  emailSubject?: string;
  aiMode?: ProviderMode;
  routingCsv?: string;
  customerCsv?: string;
}

/** Step save_case: re-check the confirmed case against the lists, then save one case. */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as SaveBody;
    const lists = await resolveLists({ routingCsv: body.routingCsv, customerCsv: body.customerCsv });
    const c = body.case;
    const errors = validateConfirmed(c, lists.routes, new Set(lists.customers.map((x) => x.id)));
    if (errors.length) return NextResponse.json({ error: errors.join(" "), errors }, { status: 422 });

    const tracked: (keyof SupportCase)[] = ["summary", "category", "responsible_team", "email_language", "status", "triage_reason"];
    const corrections = tracked
      .filter((f) => String(body.aiProposal?.[f] ?? "") !== String(c[f] ?? ""))
      .map((f) => ({ field: f, from: body.aiProposal?.[f] ?? "", to: c[f] }));

    const customer = lists.customers.find((x) => x.id === c.customer_account)!;
    const saved = await saveCase({
      summary: c.summary.trim(),
      category: c.status === "Assigned" ? c.category : c.category || "",
      responsible_team: c.status === "Assigned" ? c.responsible_team : "",
      email_language: c.email_language,
      customer_account: c.customer_account,
      status: c.status,
      triage_reason: c.status === "Needs triage" || c.suspicious_content ? c.triage_reason.trim() : "",
      suspicious_content: Boolean(c.suspicious_content),
      confidence: c.confidence,
      email_subject: String(body.emailSubject ?? "").slice(0, 200),
      customer_name: customer.company ? `${customer.name} (${customer.company})` : customer.name,
      corrections,
      ai_mode: body.aiMode ?? "demo",
      confirmed_by_coordinator: true,
    });
    return NextResponse.json(saved, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
