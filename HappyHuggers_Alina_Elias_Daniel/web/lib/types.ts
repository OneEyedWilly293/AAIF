export type Lang = "" | "en" | "fi";
export type Status = "" | "Assigned" | "Needs triage";

/** One row of the routing list: a category, an optional language and the team that handles it. */
export interface Route {
  category: string;
  team: string;
  lang: string;
  description?: string;
}

export interface Customer {
  id: string;
  name: string;
  company?: string;
  email?: string;
}

/** The SupportCase schema (10 fields) from the blueprint. */
export interface SupportCase {
  summary: string;
  category: string;
  responsible_team: string;
  email_language: Lang;
  customer_account: string;
  status: Status;
  triage_reason: string;
  suspicious_content: boolean;
  confidence: number | null;
  crm_case_reference: string;
}

export type TraceCheck = "found" | "reworded" | "unchecked";

export interface TraceItem {
  field: string;
  value: string;
  quote: string;
  check: TraceCheck;
}

export interface JudgeReport {
  available: boolean;
  scores: Record<string, number>;
  issues: string[];
  note?: string;
}

export type ProviderMode = "azure" | "openai" | "claude-code" | "demo";

export interface ProposeResult {
  mode: ProviderMode;
  model: string;
  emailText: string;
  emailSubject: string;
  /** What the model proposed, before the code check. */
  rawProposal: SupportCase;
  /** The proposal after enforce_routing_rules: this is what the coordinator reviews. */
  proposal: SupportCase;
  checks: string[];
  trace: TraceItem[];
  judge: JudgeReport;
}

export interface Lists {
  routes: Route[];
  customers: Customer[];
  source: { routing: string; customers: string };
}

export interface CrmCase extends SupportCase {
  crm_case_reference: string;
  created_at: string;
  email_subject: string;
  customer_name: string;
  /** Fields the coordinator changed from the AI proposal. */
  corrections: { field: string; from: unknown; to: unknown }[];
  ai_mode: ProviderMode;
  confirmed_by_coordinator: true;
}
