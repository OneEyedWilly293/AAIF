# Support Email Routing (Next.js)

Summarise incoming customer support emails and route each one to the right team.
Built from the HappyHuggers challenge and the `support_email_routing_v1` blueprint
(see the parent folder `HappyHuggers_Alina_Elias_Daniel/`).

The coordinator uploads an email, the AI proposes a summary, category and responsible team
from the routing list, and the coordinator picks the customer, corrects anything and confirms.
One case is saved to the CRM, either assigned to a team or marked **Needs triage**.

## Run it

```bash
npm install
cp .env.example .env.local   # optional: add an Azure OpenAI or OpenAI key
npm run dev                  # http://localhost:3000
```

With no key the app runs in **demo mode**: a simple keyword classifier stands in for the AI
so the whole workflow can be clicked through offline. Add `AZURE_API_KEY` + `AZURE_ENDPOINT`
(the spec asks for Azure OpenAI in an EU region) or `OPENAI_API_KEY` to use a real model.

`npm run test:rules` checks the routing rules without any model call.

## Workflow

| Step | Where |
|------|-------|
| 1. Coordinator uploads an email (.eml, .msg, .pdf, .txt or pasted text) | `app/page.tsx` |
| 2. Read the email locally | `lib/readEmail.ts` |
| 3. Summarise and propose category and team (Extractor) | `lib/pipeline.ts` + `prompts/extraction_requirements.md` |
| 4. Link each value to its quote in the email (SourceTracing) | `lib/pipeline.ts` `traceSources` |
| 5. Second model scores the proposal (LLMJudge) | `lib/pipeline.ts` `judge` |
| 6. Enforce the routing list in code; unclear / multi-topic / low confidence → Needs triage | `lib/routing.ts` `enforceRouting` |
| 7. Coordinator selects the customer, corrects summary/team, confirms | `app/page.tsx` |
| 8. Re-check and save one case to the CRM, return a case reference | `app/api/cases/route.ts`, `lib/crm.ts` |

## Protection against manipulative emails

- The email is fenced as untrusted material in the prompt, and `===` in it is broken up so it cannot fake the fence.
- Category and team can only come from the routing list. `enforceRouting` clears anything else, takes the team from the list for the category and language, and sends low-confidence (< 0.7) proposals to triage.
- Instruction-like wording (English and Finnish) raises the **suspicious content** flag in code, whatever the model says, and a suspicious email is never assigned automatically.
- The save endpoint validates the confirmed case again against the routing and customer lists, so the browser cannot save a route the list doesn't allow.

## Data

- `../testfiles/routing_list_sample.csv`: the default routing list (category, team, language). Recognised by a header with “category” and “team”.
- `../testfiles/customer_list_sample.csv`: the default customer list the coordinator picks from.
- Either list can be replaced by uploading a CSV in the app; uploads are used for that session only.
- `data/crm_cases.xlsx`: the simulated CRM as an Excel workbook, one row per saved case, newest first (created on first save, git-ignored). Replace `lib/crm.ts` with a real CRM API.
- **Download Excel** on `/cases`, or `GET /api/cases/export`, downloads a copy of all cases as `.xlsx`.

Both lists can also be replaced per session from the page (“Replace CSV”).

## API

- `GET /api/lists`: routing list, customer list and active AI provider
- `POST /api/propose`: multipart `email` (file) or `text`, plus optional `routingCsv` / `customerCsv`. Returns the checked proposal, quotes, judge report and rule checks
- `POST /api/cases`: `{ case, aiProposal, emailSubject, aiMode }`. Saves one case and returns it with `crm_case_reference`
- `GET /api/cases`: all saved cases

Font: Sora, SIL Open Font License 1.1 (`public/fonts/OFL.txt`).
