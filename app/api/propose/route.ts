import { NextResponse } from "next/server";
import { resolveLists } from "@/lib/lists";
import { proposeCase } from "@/lib/pipeline";
import { readEmailFile } from "@/lib/readEmail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Steps read_inputs → propose_case → trace_sources → judge_proposal → enforce_routing_rules.
 * multipart form: email (file) or text, plus optional routingCsv / customerCsv text.
 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("email");
    const pasted = String(form.get("text") ?? "");
    const lists = await resolveLists({
      routingCsv: (form.get("routingCsv") as string) || null,
      customerCsv: (form.get("customerCsv") as string) || null,
    });

    let emailText = pasted;
    if (file && typeof file !== "string" && file.size > 0) {
      emailText = await readEmailFile(file.name, Buffer.from(await file.arrayBuffer()));
    }
    if (!emailText.trim()) {
      return NextResponse.json({ error: "Paste the email text or upload an email file." }, { status: 400 });
    }

    const result = await proposeCase(emailText, lists.routes);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
