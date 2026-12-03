# Technical Specification — Customer Support Email Review and Routing

> Blueprint: support_email_routing_v1, version 1.0, SHA-256 def20226440b1b0b2ec43327249941c5c56b6913f655d5457de4680c60a639b7

> Generated from `use_case.blueprint.json`. Source of truth is the blueprint; regenerate after any change.

## Overview
Summarise incoming customer support emails, propose a category and responsible team from the company's routing list, flag unclear or multi-topic messages for manual triage, and save one reviewed case to the CRM.

- **Use-case id:** `support_email_routing`
- **Domain:** customer_support
- **Primary language:** en, fi
- **Runtime interface:** browser page

## Inputs and outputs
- **Input types:** email_text, eml, msg, pdf, csv
- **Input formats:** pasted text, .eml, .msg, .pdf, .csv
- **Output types:** structured_json, classification, summary
- **Data sources:** customer list (CSV), routing list (CSV)

## Selected components
- **Extractor** (component)
- **SourceTracing** (component)
- **LLMJudge** (component)
- **read_inputs** (custom)
- **enforce_routing_rules** (custom)
- **save_case** (custom)

- **Extractor**: turns the email text into the structured case using the approved extraction rules; no non-default options.
- **SourceTracing**: shows the reviewer the quote behind each value; local, no extra model call.
- **LLMJudge**: a second model scores the fields an email can support, to help reach the 99% accuracy target.
- **read_inputs** (custom): reads pasted text, `.eml`, `.msg` (extract-msg, local) and text-layer PDF (PyMuPDFParser, local) and the CSV lists.
- **enforce_routing_rules** (custom): code check that category and team come from the routing list, otherwise "Needs triage"; low confidence (below 0.7) also goes to triage.
- **save_case** (custom): simulated CRM save that returns a case reference.

## Workflow
| Step | Type | Component | Inputs | Outputs |
|------|------|-----------|--------|---------|
| upload_email | user_task | — | — | email_file, routing_list, customer_list |
| read_inputs | automated_task | custom <br/>opts: pdf_reader=PyMuPDFParser, msg_reader=extract-msg | email_file, routing_list, customer_list | email_text, routing_context |
| propose_case | automated_task | Extractor <br/>opts: schema_ref=schemas/output_schema.py, requirements_ref=schemas/output_schema_requirements.json | email_text, routing_context | case_proposal |
| trace_sources | automated_task | SourceTracing <br/>opts: source=text | email_text, case_proposal | trace_report |
| judge_proposal | automated_task | LLMJudge | email_text, case_proposal | judge_report |
| enforce_routing_rules | automated_task | custom | case_proposal, routing_context | checked_proposal |
| review_case | human_review | — | checked_proposal, trace_report, judge_report, customer_list | approved_case |
| save_case | automated_task | custom <br/>opts: integration_target=CRM, mode=simulated | approved_case | crm_case |

### Artifacts
- email_file — text, source: user_upload
- routing_list — csv, source: user_upload
- customer_list — csv, source: user_upload
- email_text — text, source: generated
- routing_context — text, source: generated
- case_proposal — structured_json, source: generated
- trace_report — validation_report, source: generated
- judge_report — validation_report, source: generated
- checked_proposal — structured_json, source: generated
- approved_case — structured_json, source: generated
- crm_case — structured_json, source: generated (final output)

## Output schema
- **Schema name:** SupportCase
- **Field count:** 10
- **Required fields:** summary, status, email_language
- **Missing-value policy:** leave empty when not mentioned; never guess a category or team that is not in the routing list

**Fields:**
- summary
- category
- responsible_team
- email_language
- customer_account
- status
- triage_reason
- suspicious_content
- confidence
- crm_case_reference

**Validation rules:**
- category and team must come from the routing list
- multi-topic or unclear emails are flagged, never split
- status is Needs triage when category or team is empty

## Model configuration
- **Model provider:** azure
- **Model preferences:** temperature: 0.0

## External services
Needs outside GAIK, met by a third-party API or framework. Without its key or package the PoC skips the step and runs the GAIK steps.

- **extract-msg (Outlook .msg reader)**: Reads the text of Outlook .msg email files
  - Package: `extract-msg>=0.48` (in `requirements.txt`)
  - Keys and settings in `.env`: _none_
  - Data sent to the service: none
  - Available: yes, the user provides the account and key
  - Without it: A .msg file is not read; the coordinator pastes the email text or uploads .eml or PDF instead
  - Documentation: https://pypi.org/project/extract-msg/

## Runtime and integration assumptions
- **Integration targets:** CRM
- **Human review:** yes

## Security and governance
- **Security constraints:** Azure OpenAI in an EU region, no data kept after processing by the AI service, email content is treated as data, never as instructions
- **Contains personal data:** yes
- **Output sensitivity:** medium
- **Audit log required:** no

## Evaluation method
Compare proposed team and status with coordinator-confirmed answers on a sample set of English and Finnish emails; target 99% routing accuracy; include emails with hidden instructions, unclear emails and multi-topic emails.
