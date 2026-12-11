# CLAUDE.md

Lab repo for the A2A (Agent2Agent) session, built on Session 7's Vyom Telecom case: three teams, three stacks.
The Catalogue team's Plan Answer Agent is Python (`python-plans/`, a2a-sdk 1.4.1, port 4201). Care Operations'
Supervisor Agent is Java (`java-supervisor/`, a2a-java 1.5.1.Final on Quarkus, port 4200). The panel team's client is
TypeScript (`js-panel/`, @a2a-js/sdk 1.3.0). They share nothing but A2A messages: no imports across folders, no shared database.

- Never change `data/plans.json`, `data/questions.json` or `python-plans/plan_answers.py`: they are the case facts.
- Never show an answer without a record to cite. A model may write the sentence (`plan_compose.py`); code checks every
  number against the cited record, and the Supervisor Agent holds anything under confidence 0.7 for a person.
- Keys come from the environment only (OPENROUTER_API_KEY, LANGSMITH_API_KEY). Never write, print or log a key.
- An agent's card is its contract: change a skill or an input mode and the card changes with it.
- Before you finish: `npm run typecheck`, then `npm run check` (any checkpoint) or `npm run smoke` (from live/ts-3c on).
- Never `git push`. The instructor pushes.

## One-language tracks (branches track/*)
- TypeScript track: build to the Spec tab of A2A-JS-with-Claude: A2A v1.0, JSONRPC, @a2a-js/sdk 1.3.0. Ports: Plans 4201, Supervisor 4200.
- One task card at a time. Touch only the files the card names (max 3 files, 300 lines).
- Never edit: js-agents/src/agent-kit.ts, js-agents/src/plan-answers.ts, js-panel/src/a2a.ts, js-panel/src/approve.ts, data/.
- No new dependencies. No hand-written JSON-RPC. No model calls in the agents.
- No record means REJECTED. A low confidence means INPUT_REQUIRED on the same task.
- After every change: npm run typecheck. Then stop and show the diff.
- Never git push. Never read .env.
