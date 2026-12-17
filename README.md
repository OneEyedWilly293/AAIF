# AAIF: support email triage (team HappyHuggers)

Our team's entry for the AAIF hackathon, December 2026, on Case 10: *Customer support email review and routing*.

The prototype reads a customer support email in English or Finnish and sums it up. It then proposes a category and the team responsible for it, from a routing list. Emails that are unclear, about several things at once, or suspicious are flagged for a person to sort out. The coordinator checks the proposal, corrects anything that's wrong, and confirms it as a case.

## What's here

Everything is in [`HappyHuggers_Alina_Elias_Daniel/`](HappyHuggers_Alina_Elias_Daniel):

| Part | What it is |
|---|---|
| [`web/`](HappyHuggers_Alina_Elias_Daniel/web) | The app: Next.js, React and TypeScript. Upload an email (.eml, .msg, .pdf or text), review the proposal, confirm the case. Without an API key it runs in a demo mode that can be clicked through offline. |
| [`poc/`](HappyHuggers_Alina_Elias_Daniel/poc) | The proof of concept in Python, built on GAIK and Azure OpenAI, with structured output, source quotes and a basic evaluation. |
| [`docs/`](HappyHuggers_Alina_Elias_Daniel/docs) | Technical specification, evaluation plan, user and developer guides, product canvas. |
| Blueprint and workflows | [`use_case.blueprint.json`](HappyHuggers_Alina_Elias_Daniel/use_case.blueprint.json), with the process as [BPMN](HappyHuggers_Alina_Elias_Daniel/workflow.bpmn) and [Mermaid](HappyHuggers_Alina_Elias_Daniel/workflow.mmd). |

## Run the app

```bash
cd HappyHuggers_Alina_Elias_Daniel/web
npm install
cp .env.example .env.local   # optional: add an Azure OpenAI or OpenAI key
npm run dev                  # http://localhost:3000
```

To run the Python proof of concept instead, follow [its README](HappyHuggers_Alina_Elias_Daniel/README.md).

## Team

Alina, Elias and Daniel Kwon. I led the team and gave the demo on stage.
