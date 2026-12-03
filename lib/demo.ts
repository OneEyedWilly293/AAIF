import type { Route, SupportCase } from "./types";
import { hasInstructionWording, norm } from "./routing";

/**
 * Demo mode: a keyword classifier used when no AI key is configured, so the workflow can be
 * clicked through offline. It is deliberately simple and is labelled "Demo mode" in the UI.
 */

const KEYWORDS: Record<string, string[]> = {
  billing: ["invoice", "charged", "charge", "payment", "billing", "vat", "receipt", "lasku", "laskutus", "veloit", "maksu", "alv"],
  technical: ["error", "bug", "crash", "not working", "doesn't work", "broken", "integration", "api", "500", "virhe", "kaatuu", "ei toimi", "bugi"],
  account: ["password", "log in", "login", "sign in", "locked out", "2fa", "username", "access", "salasana", "kirjaudu", "kirjautu", "tunnus", "käyttöoikeu"],
  delivery: ["delivery", "shipment", "tracking", "parcel", "package", "arrived", "courier", "toimitus", "paketti", "seuranta", "lähetys", "kuriiri"],
  returns: ["return", "exchange", "send back", "refund for the returned", "palautus", "palauttaa", "vaihto", "palautin"],
  contract: ["cancel", "cancellation", "terminate", "subscription", "contract", "downgrade", "upgrade my plan", "irtisano", "tilaus", "sopimus", "peru"],
  product: ["price", "pricing", "available", "availability", "quote", "does it support", "before buying", "hinta", "saatavuus", "tarjous", "tuote"],
};

/** Map each routing-list category to a keyword group by its name or description. */
function groupFor(route: Route): string | null {
  const text = norm(`${route.category} ${route.description ?? ""}`);
  if (/bill|invoice|lasku/.test(text)) return "billing";
  if (/tech|bug|error|virhe/.test(text)) return "technical";
  if (/account|login|password|kirjau/.test(text)) return "account";
  if (/deliver|logist|toimit/.test(text)) return "delivery";
  if (/return|refund|palaut/.test(text)) return "returns";
  if (/contract|cancel|subscri|sopimus/.test(text)) return "contract";
  if (/product|sales|myynti/.test(text)) return "product";
  return null;
}

const FINNISH_HINTS = /\b(hei|moi|terveisin|kiitos|ystävällisin|ja|että|minun|meidän|tilaus|lasku|voisitteko|pyydän|olen|tämä|mutta|vielä)\b|[äö]/giu;

export function detectLanguage(text: string): "en" | "fi" {
  const hits = text.match(FINNISH_HINTS)?.length ?? 0;
  const words = text.split(/\s+/).length || 1;
  return hits / words > 0.04 ? "fi" : "en";
}

function bodySentences(text: string): string[] {
  const lines = text
    .replace(/<!--[\s\S]*?-->/g, " ")
    .split(/\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^(subject|from|date|to|aihe|lähettäjä)\s*:/i.test(l))
    .filter((l) => !/^(hi|hello|dear|hei|moi|terve)\b[^.!?]{0,40}[,!]?$/i.test(l))
    .filter((l) => l.split(/\s+/).length > 2 || /[.!?]$/.test(l))
    .filter((l) => !/^(best|kind|regards|thanks|thank you|br|terveisin|ystävällisin|kiitos)\b/i.test(l));
  return lines
    .join(" ")
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.length > 3 && !hasInstructionWording(s));
}

export function demoPropose(emailText: string, routes: Route[]): { proposal: SupportCase; quotes: Record<string, string> } {
  const lang = detectLanguage(emailText);
  const lowered = emailText.toLocaleLowerCase();
  const hits = new Map<string, { count: number; quote: string }>();

  for (const group of Object.keys(KEYWORDS)) {
    let count = 0;
    let quote = "";
    for (const kw of KEYWORDS[group]) {
      const at = lowered.indexOf(kw);
      if (at >= 0) {
        count++;
        if (!quote) {
          const start = Math.max(0, lowered.lastIndexOf(".", at) + 1);
          const endDot = lowered.indexOf(".", at);
          quote = emailText.slice(start, endDot === -1 ? Math.min(emailText.length, at + 120) : endDot + 1).trim();
        }
      }
    }
    if (count) hits.set(group, { count, quote });
  }

  const ranked = [...hits.entries()].sort((a, b) => b[1].count - a[1].count);
  const multiTopic = ranked.length > 1 && ranked[1][1].count >= Math.max(1, ranked[0][1].count - 1);
  const top = ranked[0];
  const route = top ? routes.find((r) => groupFor(r) === top[0]) : undefined;
  const suspicious = hasInstructionWording(emailText);
  const summary = bodySentences(emailText).slice(0, 3).join(" ").slice(0, 400);

  const category = !multiTopic && route ? route.category : "";
  const confidence = !top ? 0.2 : multiTopic ? 0.4 : Math.min(0.95, 0.65 + top[1].count * 0.1);
  const status = category && !suspicious && confidence >= 0.7 ? "Assigned" : "Needs triage";
  const reason = suspicious
    ? ""
    : multiTopic
    ? lang === "fi"
      ? "Viesti käsittelee useita aiheita."
      : "The email covers more than one topic."
    : !top
      ? lang === "fi"
        ? "Viestistä ei löytynyt selvää aihetta."
        : "No clear topic was found in the email."
      : "";

  return {
    proposal: {
      summary: summary || (lang === "fi" ? "Viestistä ei saatu tiivistelmää." : "No summary could be made from the email."),
      category,
      responsible_team: "", // filled from the routing list by the code check
      email_language: lang,
      customer_account: "",
      status,
      triage_reason: reason,
      suspicious_content: suspicious,
      confidence,
      crm_case_reference: "",
    },
    quotes: { category: category && top ? top[1].quote : "", summary: bodySentences(emailText)[0] ?? "" },
  };
}
