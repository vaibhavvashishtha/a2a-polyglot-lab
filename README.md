# a2a-polyglot-lab

Session 7 built one grounded answer panel for Vyom Telecom's care floor. Now three teams own its parts, in three
stacks, and they work together only through **A2A (Agent2Agent, protocol v1.0)**, using each language's official SDK.

```
                 TypeScript                                  A2A: HTTP + JSON-RPC 2.0
        ┌──────────────────────────┐   1. read cards   ┌──────────────────────────────┐
        │ Agent-assist panel       │ ────────────────► │ Plan Answer Agent (Python)   │ :4201
        │ js-panel/                │ ◄──── tasks ───── │ python-plans/  a2a-sdk 1.4.1 │  Catalogue team
        │ @a2a-js/sdk 1.3.0        │                   └──────────────────────────────┘
        │                          │   2. if answered  ┌──────────────────────────────┐
        │                          │ ────────────────► │ Supervisor Agent (Java)      │ :4200
        │                          │ ◄──── tasks ───── │ java-supervisor/ a2a-java    │  Care Operations
        └──────────────────────────┘                   └──────────────────────────────┘
                     │ every A2A event
                     ▼
          Dashboard :4300 (npm run dashboard)
```

| Step | Branch | What you build | Run |
|---|---|---|---|
| 0 | `main` = `live/0-start` | Skeletons, data, scripts | `npm run doctor` |
| 1 | `live/1-python-plans` | Plan Answer Agent: card, executor, server (Python) | `npm run plans`, then `curl localhost:4201/.well-known/agent-card.json` |
| 2 | `live/2-java-supervisor` | Supervisor Agent: card, executor, INPUT_REQUIRED and resume (Java) | `npm run supervisor:dev` |
| 3 | `live/3-ts-panel` | Panel: discover, Plans → Supervisor, pause and approve (TypeScript) | `npm run panel -- D3` |
| 4 | `live/4-any-client` | A Python client calls the Java agent | `npm run ask -- http://localhost:4200` |
| 5 | `live/5-langchain` | LangChain writes the sentence inside the Plan Answer Agent (OpenRouter); the code checks it | `npm run ask -- http://localhost:4201 "What's the monthly data on postpaid 599?"` |
| 6 | `live/6-langgraph` | The same rule as a LangGraph graph, served over A2A by `langgraph dev` | `npm run lg:dev`, `npm run lg:card` |
| 7 | `live/7-dashboard` = `live/solution` | A dashboard that shows every card, message, task and state live | `npm run dashboard`, open http://localhost:4300 |

The questions (`data/questions.json`) are Session 7's validation ids: D1, D3 shown with a citation; D2 ("Unlimited 5G Max",
a plan that doesn't exist) and T1 (a competitor question) never shown; D7 (two 599 plans) held for a supervisor.

Setup: [docs/setup.md](docs/setup.md). Learner guide: [LAB-A2A.md](LAB-A2A.md). The three SDKs side by side: [docs/rosetta.md](docs/rosetta.md).

Every command the session uses, checked in one go: `npm run smoke`.
