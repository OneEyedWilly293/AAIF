import "server-only";
import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import type { CrmCase } from "./types";

/** Simulated CRM: cases are kept in data/crm_cases.json. Swap these two functions for a real CRM API. */
const STORE = path.join(process.cwd(), "data", "crm_cases.json");

let queue: Promise<unknown> = Promise.resolve();

export async function listCases(): Promise<CrmCase[]> {
  try {
    return JSON.parse(await fs.readFile(STORE, "utf8")) as CrmCase[];
  } catch {
    return [];
  }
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
    const tmp = `${STORE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(cases, null, 2), "utf8");
    await fs.rename(tmp, STORE);
    return saved;
  });
  queue = run.catch(() => undefined);
  return run;
}
