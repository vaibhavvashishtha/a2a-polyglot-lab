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
                     │ every A2A event                      ▲ reads every card every 1.5 s
                     ▼                                      │
          A2A control room :4300 (npm run ui) ──────────────┘
```

## Quick start

```bash
npm ci && npm run setup:py && npm run setup:java
npm run doctor        # ALL GOOD
npm run ui            # open http://localhost:4300: "No agents yet" until the first agent serves its card
```

The control room (the UI) is pre-built and is on every branch, `main` included. It knows nothing about our code. It
reads `/.well-known/agent-card.json` on ports 4201, 4200 and 4203 every 1.5 seconds, so an agent's tile appears the
moment its card is served, and its milestones light up as the agent learns to complete, reject, pause and resume.

## Repo structure

```
a2a-polyglot-lab/
├── python-plans/          Catalogue team · Plan Answer Agent (Python, a2a-sdk, port 4201)
│   ├── plan_agent.py        ← you type here (steps 1a, 1c, 1b): card, server, executor
│   ├── plan_answers.py      the answer rule from Session 7 (given; never edit: case facts)
│   ├── plan_compose.py      step 5: LangChain writes the sentence, code checks every number (given)
│   ├── ask.py               step 4: a 30-line Python A2A client for any agent (arrives on live/4-any-client)
│   └── requirements*.txt    pinned SDK versions; .venv/ is made by npm run setup:py, never committed
├── java-supervisor/       Care Operations · Supervisor Agent (Java, a2a-java on Quarkus, port 4200)
│   ├── pom.xml              pinned a2a-java 1.5.1.Final
│   ├── src/main/java/vyom/supervisor/
│   │   ├── SupervisorCard.java      ← you type here (2a): the card is a CDI bean
│   │   └── SupervisorExecutor.java  ← you type here (2b, 2c): show, hold, resume the same task
│   └── src/main/resources/application.properties   port and nothing else
├── js-panel/src/          Panel team · the agent-assist panel (TypeScript, @a2a-js/sdk)
│   ├── panel.ts             ← you type here (3a, 3b, 3c): discover, Plans first, then the supervisor
│   ├── a2a.ts               the transport helpers: find a card, stream a message, tell the UI (given)
│   ├── cards.ts             npm run cards: print both cards
│   └── approve.ts           npm run approve -- Kiran: resume the paused task
├── langgraph-plans/       step 6: the same rule as a LangGraph graph, served over A2A by langgraph dev (port 4202)
├── dashboard/             the A2A control room (port 4300): server.mjs + index.html, pre-built
├── data/                  plans.json and questions.json: Session 7's records and validation ids (read-only)
├── scripts/               every helper below; nothing in here is part of the agents
├── docs/                  setup.md (install), rosetta.md (the three SDKs side by side)
├── .claude/settings.json  Claude Code guard rails for the stretch: no git push, no .env
├── CLAUDE.md              the rules any coding agent must follow in this repo
├── LAB-A2A.md             the learner guide, step by step
└── package.json           one place for every command (npm run …), whatever the language
```

Why it is laid out this way:

- **One folder per team, one team per stack.** Each folder could be its own repo tomorrow. Nothing imports across
  folders and there is no shared database: the only contract between them is the Agent Card and A2A messages. That is
  the protocol boundary, and it is what lets Python, Java and TypeScript change independently.
- **Separation of concerns inside each agent.** The card (what I can do), the executor (how I do it) and the server
  (how I'm reached) are separate pieces. In Java they are separate files; in Python they are separate sections.
  The business rule (`plan_answers.py`) knows nothing about A2A, so it can be tested and reused without the protocol.
- **Case facts are data.** `data/` holds the plan records and question ids. Code reads them; nobody edits them.
- **The UI is an observer.** It only reads public cards and sends ordinary A2A messages, the same as any other client.
  Delete `dashboard/` and the agents still work.
- **Config without keys.** Ports and URLs have defaults and can be overridden by environment variables (`PLANS_URL`,
  `SUPERVISOR_URL`, `UI_PORT`). The only secret (step 5's OpenRouter key) comes from the shell, never from a file.
  `.gitignore` excludes `.env`, `.venv/`, `target/`, `node_modules/` and `.state/`.
- **One command surface.** Every action, in every language, is `npm run <name>`, so the class types the same thing
  whatever stack they are in.

## Checkpoint branches: one per step

Type the code yourself. If it doesn't work, switch to the finished step and carry on:

```bash
npm run step -- py-1c      # saves your work in a git stash, then switches to live/py-1c
npm run step               # lists every checkpoint
```

| Checkpoint | Branch | What is finished on it | Run | The UI shows |
|---|---|---|---|---|
| 0 | `main` = `live/0-start` | Skeletons, data, scripts, the UI | `npm run doctor`, `npm run ui` | No agents yet |
| 1a | `live/py-1a` | Plan Answer Agent: the Agent Card | `npm run plans:card` | No agents yet (nothing serves the card) |
| 1c | `live/py-1c` | … served on Starlette + uvicorn | `npm run plans` | Plans tile appears; a send gives an error (no executor yet) |
| 1b | `live/py-1b` = `live/1-python-plans` | … the executor: complete or reject | `npm run plans` | ✓ completed, ✓ rejected |
| 2a | `live/java-2a` | Supervisor Agent: the Agent Card | `npm run supervisor:dev` | Supervisor tile appears |
| 2b | `live/java-2b` | … show (≥ 0.7) or hold (INPUT_REQUIRED) | save, send | ✓ paused: INPUT_REQUIRED |
| 2c | `live/java-2c` = `live/2-java-supervisor` | … resume the same task on approval | save, Approve as Kiran | ✓ resumed the same task |
| 3a | `live/ts-3a` | Panel: discover both agents first | `npm run panel -- D3` | Panel lane: two card reads |
| 3b | `live/ts-3b` | … Plans first, stop on anything but COMPLETED | `npm run panel -- D2` | Nothing reaches the Supervisor |
| 3c | `live/ts-3c` = `live/3-ts-panel` | … then the supervisor, pause and approve | `npm run panel -- D7`, `npm run approve -- Kiran` | Three lanes, pause, approval |
| 4 | `live/4-any-client` | A Python client calls the Java agent | `npm run ask -- http://localhost:4200` | Nothing: ask.py tells no one, and the agents don't need the UI |
| 5 | `live/5-langchain` | LangChain writes the sentence, code checks it (OpenRouter) | `npm run ask -- http://localhost:4201 "…"` | An extra WORKING line |
| 6 | `live/6-langgraph` | The same rule as a LangGraph graph over A2A | `npm run lg:dev`, `npm run lg:card` | Paste the card URL into "Watch another agent": a third tile |
| 7 | `live/7-dashboard` = `live/solution` | Everything (tag `a2a-live-solution`) | `npm run up` | Everything |

The order inside step 1 is 1a → 1c → 1b on purpose: serve the card first, so the UI shows the agent before it can do any work.

## Scripts

| Command | What it does | When to use it |
|---|---|---|
| `npm run doctor` | Checks Node, Python, Java, Maven, the venv, the Java build and free ports | Before class, and whenever something "just doesn't start" |
| `npm run ui` | Starts the A2A control room on http://localhost:4300 | First thing; leave it open all session |
| `npm run up` | Starts Plans + Supervisor + the UI together (Ctrl+C stops all) | From step 3 on, or to show the finished system |
| `npm run agents` | Starts Plans + Supervisor (no UI) | When the UI is already running in another terminal |
| `npm run down` | Frees ports 4200, 4201, 4202, 4203 and 4300 | `address already in use`, or before switching branches |
| `npm run step -- <id>` | Stashes your work, switches to `live/<id>` | Your code doesn't work and the class must move on |
| `npm run reset` | down + stash + back to `main` + clears `.state/` | Before class, after a rehearsal |
| `npm run check` | Sends each running agent its card's examples and checks the states | Any checkpoint from 1b on: "does what I typed work?" |
| `npm run smoke` | Starts everything, runs every session command, checks the output (and the UI) | From `live/ts-3c` on |
| `npm run verify [url]` | Fresh clone, setup, every checkpoint branch end to end | After a push; on the lab VM before class |
| `npm run plans:card` | Prints the Python card without serving it | Step 1a |
| `npm run cards` / `panel` / `approve` / `ask` | The clients used in steps 3 and 4 | Steps 3 to 6 |
| `npm run lg:setup` / `lg:dev` / `lg:card` | LangGraph route | Step 6 |

The questions (`data/questions.json`) are Session 7's validation ids: D1, D3 shown with a citation; D2 ("Unlimited 5G Max",
a plan that doesn't exist) and T1 (a competitor question) never shown; D7 (two 599 plans) held for a supervisor.

Setup: [docs/setup.md](docs/setup.md). Learner guide: [LAB-A2A.md](LAB-A2A.md). The three SDKs side by side: [docs/rosetta.md](docs/rosetta.md).
