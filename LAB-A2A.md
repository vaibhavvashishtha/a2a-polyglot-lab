# A2A lab: three stacks, one protocol (Vyom Telecom, after Session 7)

**Case.** In Session 7 you built a panel that answers plan questions mid-call and cites the record, so the floor can
check an answer in three seconds. It worked, and now three teams own its parts: Vyom's **Catalogue team** owns the plan
data and the answer rule (Python), **Care Operations** owns supervisor approval (Java, next to their workforce
systems), and the **panel team** owns the screen agents use (TypeScript). Kiran, head of care operations: "I don't want
three custom integrations. I want one way for the panel to ask any team's agent for work, and for a supervisor to step in."

**Done when.** `npm run panel -- D3` prints `Panel D3: SHOWN · Vyom Unlimited 5G gives 75 GB a month. [PLAN-POST-599 v4]`,
D2 ("Unlimited 5G Max", a plan that doesn't exist) shows nothing and never reaches the supervisor, and D7 ("the 599
plan": two plans match) pauses for a supervisor and resumes the same task when Kiran approves.

## Setup (once)

```bash
git clone https://github.com/vaibhavvashishtha/a2a-polyglot-lab.git && cd a2a-polyglot-lab
npm ci && npm run setup:py && npm run setup:java
npm run doctor        # ALL GOOD
```

Three terminals, all in the repo. Terminal 0 runs the UI, terminal 1 runs agents, terminal 2 runs clients.

```bash
npm run ui            # terminal 0, open http://localhost:4300 and leave it open: "No agents yet"
```

The UI reads every agent's card every 1.5 seconds. As you finish each step, it shows the change by itself: a tile when
an agent serves its card, a ✓ when it completes, rejects, pauses or resumes a task.

**Stuck?** Every step is a branch. `npm run step -- py-1c` saves your work in a git stash and switches to the finished
step (`npm run step` lists them: py-1a, py-1c, py-1b, java-2a, java-2b, java-2c, ts-3a, ts-3b, ts-3c, then 4-any-client,
5-langchain, 6-langgraph, solution). `npm run check` tells you whether the running agents do what their cards promise.

## Step 1 · Python: the Plan Answer Agent (`python-plans/plan_agent.py`)

We type them in the order 1a → 1c → 1b: serve the card before the agent can do anything, and watch the UI find it.

1a. The Agent Card: name, skill `answer-plan-question`, one JSONRPC interface on port 4201, protocol version 1.0.
`npm run plans:card` prints it. The UI still says "No agents yet": nothing serves the card.
1c. Serve it: card routes + JSON-RPC routes on Starlette, run with uvicorn. The Plans tile appears in the UI.
Click D3: an error comes back, because the agent has a card but no executor yet.
1b. The executor: read the question, call `plan_answers.answer(...)`, add an `answer` artifact (text, citations,
confidence), then `complete()` on ANSWER or `reject()` with the reason (no record to cite, or out of scope).

```bash
npm run plans                                             # terminal 1
curl -s localhost:4201/.well-known/agent-card.json        # terminal 2: the card, plain JSON
npm run check                                             # terminal 2: after 1b, COMPLETED and REJECTED
```

## Step 2 · Java: the Supervisor Agent (`java-supervisor/src/main/java/vyom/supervisor/`)

2a. `SupervisorCard.java`: skill `review-answer`, JSONRPC on port 4200.
2b. `SupervisorExecutor.java`: confidence 0.7 or more → `startWork()`, a `decision` artifact `{status: SHOWN}`, `complete()`.
Below 0.7 → `requiresInput(...)` with a message saying a supervisor must approve. That is Session 7's approval queue as a
protocol state.
2c. On the supervisor's reply, `context.getTask()` is not null: same task. Approve → `{status: APPROVED, approvedBy}` and
`complete()`; otherwise `reject()`.

```bash
npm run supervisor:dev    # terminal 1: Quarkus dev mode reloads when you save
```

## Step 3 · TypeScript: the panel (`js-panel/src/panel.ts`)

3a. Read both cards first, so an outage stops the run with nothing half-done.
3b. Plans: anything but COMPLETED stops the flow. Nothing is shown and the supervisor is never asked.
3c. Supervisor: INPUT_REQUIRED is a pause, not a failure. Save `taskId` and `contextId`.

```bash
npm run agents                         # terminal 1: Python and Java together (Ctrl+C stops both; the UI keeps running)
npm run cards                          # terminal 2
npm run panel -- D3                    # SHOWN, citing PLAN-POST-599 v4
npm run panel -- D2                    # NOTHING SHOWN: no record (REJECTED at Plans)
npm run panel -- T1                    # NOTHING SHOWN: out of scope (a competitor question)
npm run panel -- D7                    # paused for a supervisor
npm run approve -- Kiran               # same task resumed, SHOWN (approved by Kiran)
PLANS_URL=http://localhost:4299 npm run panel -- D3   # outage: UNAVAILABLE, nothing sent
```

## Step 4 · Any client, any server

```bash
npm run ask -- http://localhost:4200 '{"questionId":"D3","text":"Vyom Unlimited 5G gives 75 GB a month.","confidence":0.9}'   # Python → Java
```

## Step 5 · LangChain inside an agent

The Plan Answer Agent asks a model (LangChain, via OpenRouter) to write the sentence the care agent reads. The code
then checks every number in that sentence against the cited record. A number no record supports drops the confidence
to 0.4, so the Supervisor Agent holds it for a person. The model writes; the code checks; a person decides the rest.

```bash
npm run ask -- http://localhost:4201 "What's the monthly data on postpaid 599?"
```

No OpenRouter key in your shell? The agent keeps its template sentence and tells you so.

## Step 6 · The platform route: LangGraph + Agent Server (instructor demo)

```bash
npm run lg:setup && npm run lg:dev     # terminal 3, port 4202
npm run lg:card                        # prints the card URL
npm run ask -- "<that URL>" "How much data per day on Unlimited 5G Max?"
```

Look at the state: COMPLETED, with NO_RECORD only in the text. The platform gave you A2A for free, but REJECTED is
gone. Which would you put in front of the panel?

## Step 7 · Watch them talk: the control room

The UI has been running since the start (`npm run ui`, or `npm run up` for agents and UI together). Now use it as a
client: click D3, D2, D7 on the Plans tile, or the panel buttons, then "Approve as Kiran". Every arrow is a real A2A message: card reads, SendStreamingMessage, each
state change, each artifact. Commands you type in terminal 2 show up there too.

## Stretch (pick one)

- S1. Add a Promotions Agent in the language you know best (port 4203): an offer is only valid between its `validFrom`
  and `validTo` on the call date (Session 7's P1: the Diwali offer ended 15 Nov). Expired → REJECTED with the dates.
- S2. Make the panel retry Plans once on FAILED, but never on REJECTED. Explain why in one line.
- S3. Add `securitySchemes` (a bearer token) to the Supervisor Agent's card and send the header from the panel.

## Troubleshooting

| You see | Do this |
|---|---|
| `is not answering (fetch failed)` | Terminal 1 isn't running that agent: `npm run agents` |
| `address already in use` on 4200/4201/4300 | An old process is still running: Ctrl+C in its terminal, or `npm run down` |
| My step doesn't work and the class is moving on | `npm run step -- <checkpoint>`, e.g. `npm run step -- java-2b`. Your code is in `git stash list` |
| Java build very slow the first time | Maven is downloading the SDK (~60 MB). Run `npm run setup:java` before class |
| `ModuleNotFoundError: a2a` | `npm run setup:py` |
| `fatal: invalid reference: live/...` | Use the name `npm run step` lists, e.g. `npm run step -- java-2c` |
| `.state/paused.json` not found | Run `npm run panel -- D7` first |
| UI says "No agents yet" | Correct until step 1c. After that: is terminal 1 running `npm run plans`? |
| UI tile goes grey | That agent stopped (or is restarting). It comes back by itself when the card is served again |
