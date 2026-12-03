"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SAMPLE_EMAILS } from "@/lib/samples";
import { CHECK_LABELS, CONFIDENCE_THRESHOLD, TRIAGE_REASONS, categories, norm, teamsFor } from "@/lib/routing";
import type { CrmCase, Customer, ProposeResult, Route, SupportCase } from "@/lib/types";

type Step = "upload" | "review" | "saved";

interface ListsState {
  routes: Route[];
  customers: Customer[];
  source: { routing: string; customers: string };
  provider?: { mode: string; model: string };
}

const STEP_LABELS: [Step, string][] = [
  ["upload", "1 · Upload email"],
  ["review", "2 · Review & correct"],
  ["saved", "3 · Saved to CRM"],
];

const FIELD_LABELS: Record<string, string> = {
  summary: "Summary",
  category: "Category",
  responsible_team: "Team",
  email_language: "Language",
  suspicious_content: "Suspicious content",
};

async function readText(file: File) {
  return await file.text();
}

export default function Home() {
  const [step, setStep] = useState<Step>("upload");
  const [lists, setLists] = useState<ListsState | null>(null);
  const [routingCsv, setRoutingCsv] = useState<string>("");
  const [customerCsv, setCustomerCsv] = useState<string>("");
  const [emailText, setEmailText] = useState("");
  const [emailFile, setEmailFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProposeResult | null>(null);
  const [form, setForm] = useState<SupportCase | null>(null);
  const [customerQuery, setCustomerQuery] = useState("");
  const [ackSuspicious, setAckSuspicious] = useState(false);
  const [saved, setSaved] = useState<CrmCase | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/lists")
      .then((r) => r.json())
      .then((data) => (data.error ? setError(data.error) : setLists(data)))
      .catch(() => setError("Could not load the routing and customer lists."));
  }, []);

  const replaceList = async (kind: "routing" | "customers", file: File) => {
    setError(null);
    const text = await readText(file);
    const body = kind === "routing" ? { routingCsv: text, customerCsv } : { routingCsv, customerCsv: text };
    const res = await fetch("/api/lists", { method: "POST", body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) return setError(data.error);
    if (kind === "routing") setRoutingCsv(text);
    else setCustomerCsv(text);
    setLists((prev) => ({ ...data, provider: prev?.provider }));
  };

  const propose = async () => {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      if (emailFile) fd.append("email", emailFile);
      else fd.append("text", emailText);
      if (routingCsv) fd.append("routingCsv", routingCsv);
      if (customerCsv) fd.append("customerCsv", customerCsv);
      const res = await fetch("/api/propose", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "The proposal failed.");
      setResult(data);
      setForm({ ...data.proposal });
      setAckSuspicious(false);
      setCustomerQuery("");
      setStep("review");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const update = useCallback((patch: Partial<SupportCase>) => setForm((f) => (f ? { ...f, ...patch } : f)), []);

  const routes = lists?.routes ?? [];
  const teamOptions = form ? teamsFor(routes, form.category, form.email_language) : [];
  const canAssign = Boolean(form && form.category && form.responsible_team && teamOptions.includes(form.responsible_team));

  // An assignment that the routing list no longer allows falls back to triage.
  useEffect(() => {
    if (form && form.status === "Assigned" && !canAssign) {
      const lang = form.email_language === "fi" ? "fi" : "en";
      update({ status: "Needs triage", triage_reason: form.triage_reason || TRIAGE_REASONS[lang].no_route });
    }
  }, [form, canAssign, update]);

  const setCategory = (category: string) => {
    if (!form) return;
    const teams = teamsFor(routes, category, form.email_language);
    const team = teams.length === 1 ? teams[0] : teams.includes(form.responsible_team) ? form.responsible_team : "";
    update({ category, responsible_team: team });
  };

  const setLanguage = (lang: "en" | "fi") => {
    if (!form) return;
    const teams = teamsFor(routes, form.category, lang);
    const team = teams.length === 1 ? teams[0] : teams.includes(form.responsible_team) ? form.responsible_team : "";
    update({ email_language: lang, responsible_team: team });
  };

  const setStatus = (status: "Assigned" | "Needs triage") => {
    if (!form) return;
    const lang = form.email_language === "fi" ? "fi" : "en";
    if (status === "Needs triage" && !form.triage_reason) update({ status, triage_reason: TRIAGE_REASONS[lang].model_flag });
    else if (status === "Assigned" && !form.suspicious_content) update({ status, triage_reason: "" });
    else update({ status });
  };

  const suggestedCustomer = useMemo(() => {
    if (!result || !lists) return null;
    const text = norm(result.emailText);
    return (
      lists.customers.find((c) => c.email && text.includes(norm(c.email))) ??
      lists.customers.find((c) => c.name && text.includes(norm(c.name))) ??
      null
    );
  }, [result, lists]);

  const filteredCustomers = useMemo(() => {
    const q = norm(customerQuery);
    const all = lists?.customers ?? [];
    if (!q) return all;
    return all.filter((c) => norm(`${c.id} ${c.name} ${c.company ?? ""} ${c.email ?? ""}`).includes(q));
  }, [customerQuery, lists]);

  const blockers: string[] = [];
  if (form) {
    if (!form.customer_account) blockers.push("Select the customer account.");
    if (!form.summary.trim()) blockers.push("Write a summary.");
    if (form.status === "Needs triage" && !form.triage_reason.trim()) blockers.push("Give a triage reason.");
    if (form.status === "Assigned" && form.suspicious_content && !ackSuspicious)
      blockers.push("Confirm you reviewed the suspicious content before assigning.");
  }

  const confirm = async () => {
    if (!form || !result) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case: form,
          aiProposal: result.proposal,
          emailSubject: result.emailSubject,
          aiMode: result.mode,
          routingCsv: routingCsv || undefined,
          customerCsv: customerCsv || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Saving failed.");
      setSaved(data);
      setStep("saved");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setStep("upload");
    setEmailText("");
    setEmailFile(null);
    setResult(null);
    setForm(null);
    setSaved(null);
    setError(null);
  };

  const stepIndex = STEP_LABELS.findIndex(([s]) => s === step);

  return (
    <div>
      <div className="row spread" style={{ alignItems: "flex-start" }}>
        <div>
          <h1>New support case</h1>
          <p className="lead">The AI proposes a summary, category and team. You pick the customer, correct and confirm.</p>
        </div>
        {lists?.provider && (
          <span className={`badge ${lists.provider.mode === "demo" ? "warn" : lists.provider.mode === "error" ? "bad" : "ok"}`}>
            {lists.provider.mode === "demo"
              ? "Demo mode · no AI key set"
              : lists.provider.mode === "error"
                ? lists.provider.model
                : `${({ azure: "Azure OpenAI", openai: "OpenAI", "claude-code": "Claude (local subscription)" } as Record<string, string>)[lists.provider.mode] ?? lists.provider.mode} · ${lists.provider.model}`}
          </span>
        )}
      </div>

      <div className="steps">
        {STEP_LABELS.map(([s, label], i) => (
          <span key={s} className={`step ${i === stepIndex ? "active" : i < stepIndex ? "done" : ""}`}>
            {label}
          </span>
        ))}
      </div>

      {error && (
        <div className="banner bad" style={{ marginBottom: 16 }}>
          <strong>Something went wrong</strong>
          {error}
        </div>
      )}

      {step === "upload" && (
        <div className="grid-2">
          <section className="card stack">
            <h2>Customer email</h2>
            <div
              className={`dropzone ${dragOver ? "over" : ""}`}
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) setEmailFile(f);
              }}
            >
              {emailFile ? (
                <span className="file-pill">
                  {emailFile.name}
                  <button
                    className="chip"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEmailFile(null);
                    }}
                  >
                    ✕
                  </button>
                </span>
              ) : (
                <>Drop an email file here or click to choose · .eml, .msg, .pdf, .txt</>
              )}
              <input
                ref={fileInput}
                type="file"
                accept=".eml,.msg,.pdf,.txt,.md"
                hidden
                onChange={(e) => setEmailFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="field">
              <label htmlFor="email-text">
                …or paste the email text <span className="hint">(subject, sender and body)</span>
              </label>
              <textarea
                id="email-text"
                className="email-input"
                value={emailText}
                disabled={Boolean(emailFile)}
                onChange={(e) => setEmailText(e.target.value)}
                placeholder="Subject: …&#10;From: …&#10;&#10;Hi, …"
              />
            </div>
            <div>
              <h3>Test emails</h3>
              <div className="row">
                {SAMPLE_EMAILS.map((s) => (
                  <button
                    key={s.label}
                    className="chip"
                    onClick={() => {
                      setEmailFile(null);
                      setEmailText(s.text);
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="row spread">
              <span className="hint">The email is treated as data. Instructions inside it are ignored.</span>
              <button className="primary" disabled={busy || (!emailFile && !emailText.trim()) || !lists} onClick={propose}>
                {busy && <span className="spinner" />}
                {busy ? "Reading email…" : "Summarise & propose"}
              </button>
            </div>
          </section>

          <section className="card stack">
            <h2>Reference lists</h2>
            <ListRow
              title="Routing list"
              detail={lists ? `${lists.routes.length} rows · ${categories(lists.routes).length} categories · ${lists.source.routing}` : "Loading…"}
              onFile={(f) => replaceList("routing", f)}
            />
            <ListRow
              title="Customer list"
              detail={lists ? `${lists.customers.length} customers · ${lists.source.customers}` : "Loading…"}
              onFile={(f) => replaceList("customers", f)}
            />
            {lists && (
              <details>
                <summary>Show routing list</summary>
                <table style={{ marginTop: 8 }}>
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Lang</th>
                      <th>Team</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lists.routes.map((r, i) => (
                      <tr key={i}>
                        <td>{r.category}</td>
                        <td>{r.lang || "any"}</td>
                        <td>{r.team}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            )}
            <p className="hint">
              By default the sample lists from <code>testfiles/</code> are loaded. Uploaded lists are used for this session only. The routing list needs a column with “category” and one with
              “team”; an optional “language” column lets the team depend on the email language.
            </p>
          </section>
        </div>
      )}

      {step === "review" && result && form && lists && (
        <div className="grid-review">
          <section className="stack">
            <div className="card stack">
              <div className="row spread">
                <h2 style={{ margin: 0 }}>{result.emailSubject || "Email"}</h2>
                <span className="badge grey">{result.mode === "demo" ? "Demo heuristic" : result.model}</span>
              </div>
              <div className="email-view">
                <Highlighted text={result.emailText} quotes={result.trace.map((t) => t.quote).filter(Boolean)} />
              </div>
            </div>

            <div className="card">
              <h3>Where the values come from</h3>
              <table>
                <thead>
                  <tr>
                    <th>Field</th>
                    <th>Quote in email</th>
                    <th>Check</th>
                    {result.judge.available && <th>Judge</th>}
                  </tr>
                </thead>
                <tbody>
                  {result.trace.map((t) => (
                    <tr key={t.field}>
                      <td>{FIELD_LABELS[t.field] ?? t.field}</td>
                      <td className="quote">{t.quote ? `“${t.quote}”` : "—"}</td>
                      <td>
                        <span className={`badge ${t.check === "found" ? "ok" : t.check === "reworded" ? "warn" : "grey"}`}>
                          {t.check}
                        </span>
                      </td>
                      {result.judge.available && (
                        <td>
                          <Score value={result.judge.scores[t.field]} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {result.judge.issues.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <h3>Judge notes</h3>
                  <ul className="checks">
                    {result.judge.issues.map((i, n) => (
                      <li key={n}>{i}</li>
                    ))}
                  </ul>
                </div>
              )}
              {result.judge.note && <p className="hint">{result.judge.note}</p>}
            </div>

            {result.checks.length > 0 && (
              <div className="card">
                <h3>Routing-rule checks</h3>
                <ul className="checks">
                  {result.checks.map((c) => (
                    <li key={c}>{CHECK_LABELS[c] ?? c}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="card stack">
            <div className="row spread">
              <h2 style={{ margin: 0 }}>Proposed case</h2>
              <span>
                Confidence <Score value={form.confidence ?? undefined} threshold />
              </span>
            </div>

            {form.suspicious_content && (
              <div className="banner bad">
                <strong>Suspicious content</strong>
                The email tries to steer the outcome. It was routed only by its real request and the routing list.
              </div>
            )}
            {form.status === "Needs triage" && !form.suspicious_content && (
              <div className="banner warn">
                <strong>Flagged for manual triage</strong>
                {form.triage_reason || "The email is unclear or covers several topics."}
              </div>
            )}

            <div className="field">
              <label>Customer account</label>
              {suggestedCustomer && form.customer_account !== suggestedCustomer.id && (
                <div className="row" style={{ marginBottom: 8 }}>
                  <span className="hint">Sender matches</span>
                  <button className="chip" onClick={() => update({ customer_account: suggestedCustomer.id })}>
                    {suggestedCustomer.name} · {suggestedCustomer.id}
                  </button>
                </div>
              )}
              <input
                type="search"
                placeholder="Search name, company, email or ID"
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
                style={{ marginBottom: 6 }}
              />
              <select
                size={Math.min(6, Math.max(3, filteredCustomers.length + 1))}
                value={form.customer_account}
                onChange={(e) => update({ customer_account: e.target.value })}
              >
                {/* An empty first row, so no customer looks selected until the coordinator picks one. */}
                <option value="" disabled>
                  — select the customer —
                </option>
                {filteredCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.company ? ` — ${c.company}` : ""} ({c.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="summary">Summary</label>
              <textarea id="summary" value={form.summary} onChange={(e) => update({ summary: e.target.value })} />
            </div>

            <div className="row" style={{ alignItems: "flex-start" }}>
              <div style={{ flex: 2, minWidth: 180 }}>
                <label>Category</label>
                <select value={form.category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">— none (triage) —</option>
                  {categories(routes).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ flex: 1, minWidth: 110 }}>
                <label>Language</label>
                <select value={form.email_language} onChange={(e) => setLanguage(e.target.value as "en" | "fi")}>
                  <option value="en">English</option>
                  <option value="fi">Finnish</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label>
                Responsible team <span className="hint">(from the routing list for this category and language)</span>
              </label>
              <select
                value={form.responsible_team}
                disabled={!form.category}
                onChange={(e) => update({ responsible_team: e.target.value })}
              >
                <option value="">— none —</option>
                {teamOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Status</label>
              <div className="status-toggle">
                <button
                  className={`assigned ${form.status === "Assigned" ? "on" : ""}`}
                  disabled={!canAssign}
                  title={canAssign ? "" : "Choose a category and team from the routing list first"}
                  onClick={() => setStatus("Assigned")}
                >
                  Assigned
                </button>
                <button className={`triage ${form.status === "Needs triage" ? "on" : ""}`} onClick={() => setStatus("Needs triage")}>
                  Needs triage
                </button>
              </div>
            </div>

            {(form.status === "Needs triage" || form.suspicious_content) && (
              <div className="field">
                <label htmlFor="reason">Triage reason</label>
                <input id="reason" type="text" value={form.triage_reason} onChange={(e) => update({ triage_reason: e.target.value })} />
              </div>
            )}

            {form.status === "Assigned" && form.suspicious_content && (
              <label className="row" style={{ fontWeight: 400 }}>
                <input type="checkbox" checked={ackSuspicious} onChange={(e) => setAckSuspicious(e.target.checked)} />
                I reviewed the suspicious content and still assign this case.
              </label>
            )}

            {blockers.length > 0 && (
              <ul className="checks">
                {blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}

            <div className="row spread">
              <button onClick={() => setStep("upload")}>← Back</button>
              <button className="primary" disabled={busy || blockers.length > 0} onClick={confirm}>
                {busy && <span className="spinner" />}
                Confirm & save to CRM
              </button>
            </div>
          </section>
        </div>
      )}

      {step === "saved" && saved && (
        <section className="card stack" style={{ maxWidth: 680 }}>
          <div className={`banner ${saved.status === "Assigned" ? "ok" : "warn"}`}>
            <strong>{saved.status === "Assigned" ? `Case assigned to ${saved.responsible_team}` : "Case saved as “Needs triage”"}</strong>
            One case was saved in the CRM.
          </div>
          <div>
            <h3>CRM case reference</h3>
            <div className="big-ref">{saved.crm_case_reference}</div>
          </div>
          <dl className="kv">
            <dt>Customer</dt>
            <dd>
              {saved.customer_name} ({saved.customer_account})
            </dd>
            <dt>Category</dt>
            <dd>{saved.category || "—"}</dd>
            <dt>Team</dt>
            <dd>{saved.responsible_team || "—"}</dd>
            <dt>Status</dt>
            <dd>{saved.status}</dd>
            {saved.triage_reason && (
              <>
                <dt>Triage reason</dt>
                <dd>{saved.triage_reason}</dd>
              </>
            )}
            <dt>Summary</dt>
            <dd>{saved.summary}</dd>
            <dt>Corrections</dt>
            <dd>{saved.corrections.length ? saved.corrections.map((c) => FIELD_LABELS[c.field] ?? c.field).join(", ") : "None — AI proposal accepted"}</dd>
          </dl>
          <div className="row">
            <button className="primary" onClick={reset}>
              Next email
            </button>
            <a className="btn" href="/cases">
              View all cases
            </a>
            <a className="btn" href="/api/cases/export" download>
              Download CRM (Excel)
            </a>
          </div>
        </section>
      )}
    </div>
  );
}

function ListRow({ title, detail, onFile }: { title: string; detail: string; onFile: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="row spread">
      <div>
        <div style={{ fontWeight: 600 }}>{title}</div>
        <div className="hint">{detail}</div>
      </div>
      <button className="chip" onClick={() => ref.current?.click()}>
        Replace CSV
      </button>
      <input
        ref={ref}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function Score({ value, threshold }: { value?: number; threshold?: boolean }) {
  if (value === undefined || value === null) return <span className="muted">—</span>;
  const low = threshold ? value < CONFIDENCE_THRESHOLD : value < 0.7;
  return (
    <span className="row" style={{ display: "inline-flex", gap: 6 }}>
      <span className={`meter ${low ? "low" : ""}`}>
        <span style={{ width: `${Math.round(value * 100)}%` }} />
      </span>
      <span className="small muted">{Math.round(value * 100)}%</span>
    </span>
  );
}

/** Highlights each quote the model cited (only exact matches). */
function Highlighted({ text, quotes }: { text: string; quotes: string[] }) {
  const lower = text.toLowerCase();
  const ranges: [number, number][] = [];
  for (const q of quotes) {
    const at = lower.indexOf(q.toLowerCase());
    if (at >= 0) ranges.push([at, at + q.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  const parts: React.ReactNode[] = [];
  let pos = 0;
  merged.forEach(([s, e], i) => {
    if (s > pos) parts.push(text.slice(pos, s));
    parts.push(<mark key={i}>{text.slice(s, e)}</mark>);
    pos = e;
  });
  parts.push(text.slice(pos));
  return <>{parts}</>;
}
