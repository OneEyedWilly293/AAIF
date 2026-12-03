import { NextResponse } from "next/server";
import { resolveLists } from "@/lib/lists";
import { getProvider } from "@/lib/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET: the default lists. POST {routingCsv?, customerCsv?}: parse uploaded lists (not stored). */
export async function GET() {
  try {
    const lists = await resolveLists();
    let provider;
    try {
      provider = getProvider();
    } catch (e) {
      provider = { mode: "error", model: (e as Error).message };
    }
    return NextResponse.json({ ...lists, provider });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { routingCsv?: string; customerCsv?: string };
    return NextResponse.json(await resolveLists(body));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
