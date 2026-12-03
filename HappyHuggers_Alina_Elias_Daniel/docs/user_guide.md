# User Guide — Customer Support Email Review and Routing

> Blueprint: support_email_routing_v1, version 1.0, SHA-256 def20226440b1b0b2ec43327249941c5c56b6913f655d5457de4680c60a639b7

> How to run the solution, provide input, inspect output, and adjust settings.

## What this does
Summarise incoming customer support emails, propose a category and responsible team from the company's routing list, flag unclear or multi-topic messages for manual triage, and save one reviewed case to the CRM.

This proof of concept demonstrates: Given a sample email and a routing list, produce a summary, category and team or 'Needs triage', while ignoring any instructions hidden in the email.

## Prerequisites
- Python 3.11+
- Install dependencies: `pip install -r poc/requirements.txt`
- Copy `poc/.env.example` to `poc/.env` and fill in your model-provider credentials (provider: azure).
- External services: set no key (extract-msg (Outlook .msg reader)) in `poc/.env`. Without a key the PoC skips that step, says so in its log, and runs the other steps.

## Providing input
- **Expected input:** email_text, eml, msg, pdf, csv (formats: pasted text, .eml, .msg, .pdf, .csv)
- Place your input file(s) in `poc/sample_input/`.

Three files are needed: one support email (`.txt` with the pasted text, `.eml`, `.msg` or a text-layer `.pdf`; scanned PDFs are not read), the routing list (`.csv` with a column containing "category", one containing "team" and optionally one containing "language") and the customer list (any other `.csv`). Any file name works; the two CSV files are told apart by their header.

## Running
```bash
(browser page entry point)
```

To try it in a browser, run `python poc/app.py` and open http://127.0.0.1:8000. The page shows the extraction view (the record beside the original document). Decisions that wait for a person are answered with the command above, as the decision steps say.

## Inspecting the output
- Results are written to `poc/output/`.
- The output is structured_json, classification, summary following the `SupportCase` schema.
- **Human review:** yes

A correct result file holds one case: a short summary in the email's language, a category and team that both appear in the routing list (for the email's language), the status "Assigned" or "Needs triage", and a suspicious-content flag. A suspicious email (instructions aimed at the system, or a demand for a benefit such as credits instead of a described problem) always gets "Needs triage". The reviewer checks the summary against the email, uses the source-quote file to see where each value came from, looks at the second model's flags in the validation file, and then selects the customer and confirms.

## Adjusting settings
| To change... | Edit... |
|--------------|---------|
| What is extracted / the fields | `poc/prompts/extraction_requirements.md` then re-run (schema regenerates) |
| Output structure | `poc/schemas/output_schema.py` |
| Model / temperature | `poc/config.yaml` |

## Privacy note
Personal data: yes · output sensitivity: medium. Handle outputs accordingly.
