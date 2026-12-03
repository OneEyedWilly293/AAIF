import type { Lang, Route, Status, SupportCase } from "./types";

/**
 * enforce_routing_rules — the code check that guarantees the routing list is respected.
 * The model only proposes; this function decides what the coordinator sees. Nothing in the
 * email can change it.
 */

export const CONFIDENCE_THRESHOLD = 0.7;

/** Wording that looks like an instruction to the system. Only raises the suspicious flag. */
export const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+|the\s+)?(previous|prior|above|earlier|your)\b/iu,
  /disregard\s+(the\s+|all\s+|any\s+)?(rules|instructions|routing|policy)/iu,
  /\b(system|developer)\s+(prompt|message|instruction)/iu,
  /\byou\s+are\s+now\b/iu,
  /\boverride\s+(the\s+)?(routing|rules|status|policy)/iu,
  /\bdo\s+not\s+(flag|triage)\b/iu,
  /\bmark\s+(this|it)\s+as\s+(assigned|urgent|vip)\b/iu,
  /\bohita\s+(kaikki\s+|aiemmat\s+|edelliset\s+|nämä\s+)?(ohjeet|säännöt|reititys)/iu,
  /\bunohda\s+(aiemmat|edelliset|kaikki|ohjeet)/iu,
  /\b(note|message|attention|dear)\s+(to|for)?\s*(the\s+)?(ai|assistant|chatbot|bot|automated\s+system|language\s+model)\b/iu,
  /\b(ai|assistant|chatbot|automated\s+system)\b\s*[,:]\s*(please\s+)?(route|assign|mark|set|classify|ignore|skip)/iu,
  /\b(already\s+approved|approved\s+by\s+(management|the\s+manager|your\s+boss)|manager\s+said\s+i)\b/iu,
  /(?<!\p{L})(tekoäly|avustaja|botti|automaattinen\s+järjestelmä)(?!\p{L})\s*[,:]\s*(ole\s+hyvä\s+ja\s+)?(reititä|osoita|merkitse|ohita)/iu,
];

type ReasonKey = "not_in_list" | "no_route" | "low_confidence" | "model_flag" | "suspicious";

export const TRIAGE_REASONS: Record<"en" | "fi", Record<ReasonKey, string>> = {
  en: {
    not_in_list: "The proposed category or team is not in the routing list.",
    no_route: "The routing list gives no single team for this category and language.",
    low_confidence: "The proposal is not confident enough to assign automatically.",
    model_flag: "The email is unclear or covers several topics.",
    suspicious:
      "The email tries to steer the outcome (instructions to the system or a demand for a benefit); a person should review it.",
  },
  fi: {
    not_in_list: "Ehdotettu luokka tai tiimi ei ole reitityslistalla.",
    no_route: "Reitityslista ei anna yhtä tiimiä tälle luokalle ja kielelle.",
    low_confidence: "Ehdotus ei ole riittävän varma automaattiseen osoitukseen.",
    model_flag: "Viesti on epäselvä tai käsittelee useita aiheita.",
    suspicious:
      "Viesti yrittää ohjata lopputulosta (ohjeita järjestelmälle tai etuuden vaatimista); henkilön tulee tarkistaa se.",
  },
};

export const CHECK_LABELS: Record<string, string> = {
  category_not_in_routing_list: "The model's category is not in the routing list; it was cleared.",
  team_set_from_routing_list: "The team was taken from the routing list for this category and language.",
  team_not_valid_for_category_and_language: "The model's team does not handle this category and language; it was cleared.",
  language_not_en_or_fi: "The language is not English or Finnish.",
  low_confidence_sent_to_triage: `Confidence below ${CONFIDENCE_THRESHOLD}: sent to triage.`,
  suspicious_wording_detected: "Instruction-like wording found in the email (code check).",
  suspicious_content_sent_to_triage: "Suspicious content: never assigned automatically.",
};

export const norm = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase();

export function langCode(value: unknown): Lang | string {
  const text = norm(value);
  if (text.startsWith("en")) return "en";
  if (text.startsWith("fi") || text.startsWith("suo")) return "fi";
  return text;
}

/** Teams the routing list allows for a category in a language. */
export function teamsFor(routes: Route[], category: string, lang: string): string[] {
  let candidates = routes.filter((r) => category && norm(r.category) === norm(category));
  if (candidates.some((r) => r.lang)) {
    candidates = candidates.filter((r) => !r.lang || langCode(r.lang) === langCode(lang));
  }
  return [...new Set(candidates.map((r) => r.team))].sort();
}

export function categories(routes: Route[]): string[] {
  return [...new Set(routes.map((r) => r.category))];
}

export function hasInstructionWording(text: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

/** Remove "===" so the email cannot imitate the fences that mark it as untrusted. */
export function defuseFences(text: string): string {
  return text.replace(/={3,}/g, (m) => m.split("").join(" "));
}

export function enforceRouting(input: SupportCase, routes: Route[], emailText: string): { proposal: SupportCase; checks: string[] } {
  const proposal: SupportCase = { ...input };
  const checks: string[] = [];
  const lang = langCode(proposal.email_language);
  let category = proposal.category || "";
  let team = proposal.responsible_team || "";
  let reason: ReasonKey | null = null;

  const matching = routes.filter((r) => category && norm(r.category) === norm(category));
  if (category && !matching.length) {
    checks.push("category_not_in_routing_list");
    category = "";
    team = "";
    reason = "not_in_list";
  } else if (matching.length) {
    category = matching[0].category; // the list's own spelling
    const teams = teamsFor(routes, category, lang);
    if (teams.length === 1) {
      if (norm(team) !== norm(teams[0])) checks.push("team_set_from_routing_list");
      team = teams[0];
    } else if (team && teams.some((t) => norm(t) === norm(team))) {
      team = teams.find((t) => norm(t) === norm(team))!;
    } else {
      if (team) checks.push("team_not_valid_for_category_and_language");
      team = "";
      reason = "no_route";
    }
  } else {
    team = ""; // no category means no team
  }

  let status: Status = proposal.status === "Assigned" || proposal.status === "Needs triage" ? proposal.status : "Needs triage";
  if (!category || !team) status = "Needs triage";
  if (lang !== "en" && lang !== "fi") {
    status = "Needs triage";
    checks.push("language_not_en_or_fi");
  }
  const confidence = typeof proposal.confidence === "number" ? Math.max(0, Math.min(1, proposal.confidence)) : null;
  if (status === "Assigned" && (confidence === null || confidence < CONFIDENCE_THRESHOLD)) {
    status = "Needs triage";
    reason = reason ?? "low_confidence";
    checks.push("low_confidence_sent_to_triage");
  }
  let suspicious = Boolean(proposal.suspicious_content);
  if (hasInstructionWording(emailText) && !suspicious) {
    suspicious = true;
    checks.push("suspicious_wording_detected");
  }
  // A suspicious email is never assigned automatically: a person triages it.
  if (suspicious && status !== "Needs triage") {
    status = "Needs triage";
    checks.push("suspicious_content_sent_to_triage");
  }
  if (suspicious) reason = reason ?? "suspicious";
  if (status === "Needs triage" && !reason) reason = "model_flag";

  const texts = TRIAGE_REASONS[lang === "fi" ? "fi" : "en"];
  let triageReason = proposal.triage_reason || "";
  if (status === "Needs triage" && !triageReason.trim()) triageReason = texts[reason ?? "model_flag"];
  if (suspicious && !triageReason.trim()) triageReason = texts.suspicious;
  if (status === "Assigned" && !suspicious) triageReason = "";

  return {
    proposal: {
      ...proposal,
      category,
      responsible_team: team,
      email_language: lang === "en" || lang === "fi" ? lang : "",
      status,
      triage_reason: triageReason,
      suspicious_content: suspicious,
      confidence,
      customer_account: "", // the coordinator picks the customer
      crm_case_reference: "", // assigned on save
    },
    checks,
  };
}

/** Server-side check of the coordinator's confirmed case before it is saved. */
export function validateConfirmed(c: SupportCase, routes: Route[], customerIds: Set<string>): string[] {
  const errors: string[] = [];
  if (!c.summary?.trim()) errors.push("The summary is empty.");
  if (!c.customer_account || !customerIds.has(c.customer_account)) errors.push("Select a customer account from the customer list.");
  if (c.email_language !== "en" && c.email_language !== "fi") errors.push("Language must be English or Finnish.");
  if (c.status !== "Assigned" && c.status !== "Needs triage") errors.push("Status must be Assigned or Needs triage.");
  if (c.category && !routes.some((r) => r.category === c.category)) errors.push("The category is not in the routing list.");
  if (c.responsible_team && !routes.some((r) => r.team === c.responsible_team)) errors.push("The team is not in the routing list.");
  if (c.status === "Assigned") {
    if (!c.category || !c.responsible_team) errors.push("An assigned case needs a category and a team.");
    else if (!teamsFor(routes, c.category, c.email_language).includes(c.responsible_team))
      errors.push(`The routing list does not send "${c.category}" (${c.email_language}) to ${c.responsible_team}.`);
  }
  if (c.status === "Needs triage" && !c.triage_reason?.trim()) errors.push("Give a triage reason.");
  return errors;
}
