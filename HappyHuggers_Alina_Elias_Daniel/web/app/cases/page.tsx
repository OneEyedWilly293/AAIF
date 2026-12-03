import { listCases } from "@/lib/crm";

export const dynamic = "force-dynamic";

export default async function CasesPage() {
  const cases = await listCases();
  return (
    <div>
      <div className="row spread">
        <div>
          <h1>CRM cases</h1>
          <p className="lead">
            Cases confirmed by a coordinator. Simulated CRM: stored in the Excel file <code>data/crm_cases.xlsx</code>.
          </p>
        </div>
        {cases.length > 0 && (
          <a className="btn primary" href="/api/cases/export" download>
            Download Excel
          </a>
        )}
      </div>
      <div className="card">
        {cases.length === 0 ? (
          <p className="muted">
            No cases yet. <a href="/">Route the first email →</a>
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Reference</th>
                <th>Saved</th>
                <th>Customer</th>
                <th>Summary</th>
                <th>Category / team</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr key={c.crm_case_reference}>
                  <td style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{c.crm_case_reference}</td>
                  <td className="small muted" style={{ whiteSpace: "nowrap" }}>
                    {new Date(c.created_at).toLocaleString("fi-FI")}
                  </td>
                  <td>{c.customer_name}</td>
                  <td style={{ maxWidth: 380 }}>
                    {c.summary}
                    {c.triage_reason && <div className="small muted">↳ {c.triage_reason}</div>}
                  </td>
                  <td>
                    {c.category || "—"}
                    <div className="small muted">{c.responsible_team || "—"}</div>
                  </td>
                  <td>
                    <span className={`badge ${c.status === "Assigned" ? "ok" : "warn"}`}>{c.status}</span>
                    {c.suspicious_content && (
                      <div style={{ marginTop: 4 }}>
                        <span className="badge bad">suspicious</span>
                      </div>
                    )}
                    {c.corrections.length > 0 && <div className="small muted">{c.corrections.length} corrected</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
