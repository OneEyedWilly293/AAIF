import { casesWorkbook, listCases } from "@/lib/crm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Download every saved CRM case as an Excel workbook. */
export async function GET() {
  const buffer = await casesWorkbook(await listCases()).xlsx.writeBuffer();
  const date = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(buffer as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="crm_cases_${date}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
