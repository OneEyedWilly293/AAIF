# HappyHuggers

HappyHuggers is a GAIK proof of concept for Case 10, **Customer Support Email Review and Routing**. It summarises English and Finnish support emails, proposes a category and responsible team from a routing list, and flags unclear, multi-topic, or suspicious messages for manual triage.

The prototype produces a structured case, source quotes and validation results when available, and a simulated CRM record. A coordinator would review and confirm the proposed case in the production workflow.

## Run locally

Use Python 3.11 or newer. From this directory, open `poc/`, where both `requirements.txt` and `app.py` live. These commands are for Linux and macOS.

```bash
cd poc
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

For a fresh setup, copy [`.env.example`](poc/.env.example) to `poc/.env` from the project directory, or run `cp .env.example .env` from `poc/`. The [default configuration](poc/config.yaml) uses Azure OpenAI. Fill in `AZURE_API_KEY` and `AZURE_ENDPOINT`, then set the extraction and judge models in `config.yaml` to the Azure deployment names you can use. For OpenAI or another provider, follow the [PoC provider setup](poc/README.md#setup).

Start the browser app from `poc/`.

```bash
python app.py
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) and upload the inputs below. For a terminal run, put the inputs in `poc/sample_input/` and run `python run_poc.py` from `poc/`. The terminal run writes its JSON files to `poc/output/`.

## Inputs

- One support email as plain text (`.txt` or `.md`), `.eml`, Outlook `.msg`, or a PDF with selectable text.
- A routing CSV with `category` and `team` columns. An optional `language` column can distinguish English (`en`) and Finnish (`fi`) routes.
- An optional customer-list CSV. The prototype counts its rows. Customer selection belongs to the coordinator review step.

## Project files

- [PoC guide](poc/README.md) covers configuration, outputs, and the evaluation command.
- [Blueprint](use_case.blueprint.json), [BPMN workflow](workflow.bpmn), and [Mermaid workflow](workflow.mmd) describe the solution design.
- The [technical specification](docs/technical_specification.md) and [evaluation plan](docs/evaluation_plan.md) describe the implementation and how to assess routing quality.
- [Team contribution guide](../CONTRIBUTING.md) covers commits and pull requests.
