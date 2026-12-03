import "server-only";
import { randomBytes } from "crypto";
import ExcelJS from "exceljs";
import { promises as fs } from "fs";
import path from "path";
import type { CrmCase } from "./types";

/**
 * Simulated CRM: cases are kept in the Excel file data/crm_cases.xlsx, one row per case
 * (newest first). Open it in Excel, or download a copy from /api/cases/export.
 * Swap listCases and saveCase for a real CRM API.
 */
export const STORE = path.join(process.cwd(), "data", "crm_cases.xlsx");
const SHEET = "CRM cases";

/** Columns of the sheet: field, header text and column width. */
const COLUMNS: { key: keyof CrmCase; header: string; width: number }[] = [
  { key: "crm_case_reference", header: "CRM case reference", width: 22 },
  { key: "created_at", header: "Saved at", width: 20 },
  { key: "customer_account", header: "Customer account", width: 16 },
  { key: "customer_name", header: "Customer", width: 28 },
  { key: "email_subject", header: "Email subject", width: 36 },
  { key: "email_language", header: "Language", width: 10 },
  { key: "summary", header: "Summary", width: 60 },
  { key: "category", header: "Category", width: 24 },
  { key: "responsible_team", header: "Responsible team", width: 24 },
  { key: "status", header: "Status", width: 14 },
  { key: "triage_reason", header: "Triage reason", width: 40 },
  { key: "suspicious_content", header: "Suspicious content", width: 12 },
  { key: "confidence", header: "Confidence", width: 12 },
  { key: "ai_mode", header: "AI", width: 14 },
  { key: "confirmed_by_coordinator", header: "Confirmed by coordinator", width: 14 },
  { key: "corrections", header: "Corrections (JSON)", width: 40 },
];

let queue: Promise<unknown> = Promise.resolve();

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && "richText" in value) return value.richText.map((r) => r.text).join("");
  if (typeof value === "object" && "text" in value) return String(value.text);
  if (typeof value === "object" && "result" in value) return String(value.result ?? "");
  return String(value);
}

function fromRow(row: ExcelJS.Row): CrmCase {
  const r = Object.fromEntries(COLUMNS.map((c, i) => [c.key, cellText(row.getCell(i + 1).value)])) as Record<keyof CrmCase, string>;
  let corrections: CrmCase["corrections"] = [];
  try {
    corrections = JSON.parse(r.corrections || "[]");
  } catch {
    /* keep empty: the cell was edited by hand */
  }
  return {
    crm_case_reference: r.crm_case_reference,
    created_at: r.created_at,
    customer_account: r.customer_account,
    customer_name: r.customer_name,
    email_subject: r.email_subject,
    email_language: r.email_language as CrmCase["email_language"],
    summary: r.summary,
    category: r.category,
    responsible_team: r.responsible_team,
    status: r.status as CrmCase["status"],
    triage_reason: r.triage_reason,
    suspicious_content: /^(true|yes|1)$/i.test(r.suspicious_content),
    confidence: r.confidence === "" ? null : Number(r.confidence),
    ai_mode: (r.ai_mode || "demo") as CrmCase["ai_mode"],
    confirmed_by_coordinator: true,
    corrections,
  };
}

/** Values for one sheet row. Text is written as text cells, so email content never becomes a formula. */
function toRow(c: CrmCase): ExcelJS.CellValue[] {
  return COLUMNS.map(({ key }) => {
    const v = c[key];
    if (key === "corrections") return JSON.stringify(v ?? []);
    if (key === "created_at") return new Date(String(v));
    if (key === "confidence") return v == null ? null : Number(v);
    if (typeof v === "boolean") return v ? "yes" : "no";
    return v == null ? "" : String(v);
  });
}

/** Build the workbook for a list of cases: a formatted, filterable sheet with a frozen header row. */
export function casesWorkbook(cases: CrmCase[]): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Support Email Routing";
  const ws = wb.addWorksheet(SHEET, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = COLUMNS.map((c) => ({ header: c.header, width: c.width }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EBF7" } };
  for (const c of cases) ws.addRow(toRow(c));
  const col = (key: keyof CrmCase) => ws.getColumn(COLUMNS.findIndex((c) => c.key === key) + 1);
  col("created_at").numFmt = "yyyy-mm-dd hh:mm";
  col("confidence").numFmt = "0%";
  for (const key of ["summary", "triage_reason", "email_subject"] as const) col(key).alignment = { wrapText: true, vertical: "top" };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } };
  return wb;
}

export async function listCases(): Promise<CrmCase[]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.readFile(STORE);
  } catch {
    return [];
  }
  const ws = wb.getWorksheet(SHEET) ?? wb.worksheets[0];
  if (!ws) return [];
  const cases: CrmCase[] = [];
  ws.eachRow((row, n) => {
    if (n > 1 && cellText(row.getCell(1).value)) cases.push(fromRow(row));
  });
  return cases;
}

function newReference(): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `CRM-${ymd}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export function saveCase(record: Omit<CrmCase, "crm_case_reference" | "created_at">): Promise<CrmCase> {
  const run = queue.then(async () => {
    const cases = await listCases();
    const saved: CrmCase = { ...record, crm_case_reference: newReference(), created_at: new Date().toISOString() };
    cases.unshift(saved);
    await fs.mkdir(path.dirname(STORE), { recursive: true });
    const tmp = `${STORE}.tmp`;
    await casesWorkbook(cases).xlsx.writeFile(tmp);
    try {
      await fs.rename(tmp, STORE);
    } catch (e) {
      await fs.rm(tmp, { force: true });
      throw new Error(`Could not write ${path.basename(STORE)} (is it open and locked in Excel?): ${(e as Error).message}`);
    }
    return saved;
  });
  queue = run.catch(() => undefined);
  return run;
}
