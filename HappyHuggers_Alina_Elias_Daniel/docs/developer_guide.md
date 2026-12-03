# Developer Guide — Customer Support Email Review and Routing

> Blueprint: support_email_routing_v1, version 1.0, SHA-256 def20226440b1b0b2ec43327249941c5c56b6913f655d5457de4680c60a639b7

> Package structure, extension points, component configuration, tests, and evaluation.

## Architecture
This use case is driven by an **executable JSON blueprint** (`use_case.blueprint.json`) — the single source of truth. The PoC, the visual workflows (`workflow.mmd`, `workflow.bpmn`), and these docs are all *generated from it*. To change behaviour, edit the blueprint and regenerate; never hand-edit generated artifacts.

## Pipeline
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

### Components and their options
- **Extractor** (component)
- **SourceTracing** (component)
- **LLMJudge** (component)
- **read_inputs** (custom)
- **enforce_routing_rules** (custom)
- **save_case** (custom)

- **Extractor** (`DataExtractor` with the saved schema): built from the `extraction` stage in `config.yaml` (Azure, `gpt-6-luna`). The schema and requirements are loaded from `schemas/output_schema.py` and `schemas/output_schema_requirements.json`; the rules text is `prompts/extraction_requirements.md`.
- **SourceTracing**: default policy, `source="text"`. It asks the extractor for the quote behind each value and checks the values against the text the extractor read.
- **LLMJudge**: built from the `judge` stage in `config.yaml`; it scores only the fields an email can support (summary, category, team, language, suspicious content).
- **Custom steps** (`read_inputs`, `enforce_routing_rules`, `save_case`) are plain functions in `run_poc.py`. The confidence threshold is the constant `CONFIDENCE_THRESHOLD` (0.7); the instruction-like wording patterns are `_INJECTION_PATTERNS`.

## Layout (PoC)
```
poc/
  run_poc.py            <- pipeline entry point
  config.yaml           <- model names, temperature, paths
  requirements.txt
  .env.example
  schemas/              <- output_schema.py (Pydantic) + requirements + hash
  prompts/              <- extraction_requirements.md, validation_rubric.md
  sample_input/  output/
  evals/                <- run_basic_eval.py
```

## Extension points
- **Add/replace a component:** update `components` + `workflow.steps` + `artifacts` in the blueprint, re-validate, regenerate.
- **Change the schema/fields:** edit `target_output_spec` (and `prompts/extraction_requirements.md`); the schema regenerates on the next run via the requirements hash.
- **Tune a component option:** set it in `workflow.steps[].parameters` (e.g. `enhanced_transcript`, `include_verification`, `hybrid_search`).

## Configuration
- **Model provider:** azure
- **Model preferences:** temperature: 0.0
- **Integration targets:** CRM

## Tests and evaluation
- Evaluation requirements: Compare proposed team and status with coordinator-confirmed answers on a sample set of English and Finnish emails; target 99% routing accuracy; include emails with hidden instructions, unclear emails and multi-topic emails.
- See `evals/` for the basic evaluation script and `evaluation_plan.md` for the full plan.

- The email is fenced in the extractor input as untrusted material and `===` is removed from it so it cannot imitate the fence. Keep both when changing `run_poc.py`.
- Category and team must stay in the routing list: `enforce_routing_rules` is what guarantees it, not the model.
- The routing list is recognised by its header (a column containing "categ" and one containing "team"); the customer list is any other CSV.
- SourceTracing marks values that are not copied from the email (status, confidence, triage reason) as "reworded" or "unchecked"; this is expected.
- `.msg` reading needs `extract-msg`; without it the run stops with a message.
