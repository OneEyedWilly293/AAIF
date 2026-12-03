import Papa from "papaparse";
import type { Customer, Route } from "./types";

export type Row = Record<string, string>;

export function parseCsv(text: string): Row[] {
  const result = Papa.parse<Row>(text.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
    delimitersToGuess: [",", ";", "\t", "|"],
  });
  return result.data.map((row) =>
    Object.fromEntries(
      Object.entries(row)
        .filter(([key]) => key)
        .map(([key, value]) => [key.trim(), String(value ?? "").trim()]),
    ),
  );
}

export function column(row: Row | undefined, ...needles: string[]): string | undefined {
  if (!row) return undefined;
  const keys = Object.keys(row);
  for (const needle of needles) {
    const hit = keys.find((key) => key.toLowerCase().includes(needle));
    if (hit) return hit;
  }
  return undefined;
}

/** The routing list is recognised by its header: a column containing "categ" and one containing "team". */
export function isRoutingList(rows: Row[]): boolean {
  return Boolean(column(rows[0], "categ") && column(rows[0], "team"));
}

export function parseRouting(rows: Row[]): Route[] {
  const head = rows[0];
  const cat = column(head, "categ", "luokka");
  const team = column(head, "team", "tiimi");
  const lang = column(head, "lang", "kieli");
  const desc = column(head, "desc", "kuvaus");
  if (!cat || !team) {
    throw new Error("The routing list needs a column with 'category' and a column with 'team' in its header.");
  }
  const routes = rows
    .filter((row) => row[cat] && row[team])
    .map((row) => ({
      category: row[cat],
      team: row[team],
      lang: lang ? row[lang] ?? "" : "",
      description: desc ? row[desc] : undefined,
    }));
  if (!routes.length) throw new Error("The routing list has no usable rows (category and team).");
  return routes;
}

export function parseCustomers(rows: Row[]): Customer[] {
  const head = rows[0];
  const id = column(head, "account", "id", "number", "asiakasnumero");
  const name = column(head, "name", "nimi");
  const company = column(head, "company", "yritys", "organi");
  const email = column(head, "mail", "sähköposti");
  if (!id && !name) throw new Error("The customer list needs an account/id column or a name column.");
  return rows
    .map((row, index) => ({
      id: (id && row[id]) || `ROW-${index + 1}`,
      name: (name && row[name]) || (id && row[id]) || `Customer ${index + 1}`,
      company: company ? row[company] : undefined,
      email: email ? row[email] : undefined,
    }))
    .filter((c) => c.id);
}
