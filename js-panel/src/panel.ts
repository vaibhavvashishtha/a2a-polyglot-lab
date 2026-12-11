// npm run panel -- D3
// The agent-assist panel's backend (Vyom's panel team, TypeScript). It knows nothing about Python or Java:
// it reads two Agent Cards and sends A2A messages.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { connect, send, userMessage, PLANS_URL, SUPERVISOR_URL } from './a2a.js';

const id = process.argv[2] ?? 'D3';
const question = JSON.parse(readFileSync('data/questions.json', 'utf8'))[id]?.question;
if (!question) throw new Error(`Unknown question ${id}. Try D1, D2, D3, D7 or T1.`);
console.log(`${id}: ${question}`);

// 3a. Discover both agents first, so an outage stops us before any work starts.
let plans, supervisor;
try {
  plans = await connect(PLANS_URL);
  supervisor = await connect(SUPERVISOR_URL);
} catch (err) {
  console.log(`✗ ${(err as Error).message}\nPanel ${id}: UNAVAILABLE (nothing was sent)`);
  process.exit(1);
}
console.log(`found ${plans.name} at ${PLANS_URL}\nfound ${supervisor.name} at ${SUPERVISOR_URL}`);

// 3b. Ask for a grounded answer. Anything but COMPLETED: show nothing. Never guess.
const a = await send(plans.client, 'Plans     ', userMessage({ questionId: id, question }));
if (a.state !== 'COMPLETED') {
  console.log(`Stopped at Plans (${a.state}). The supervisor was never asked.\nPanel ${id}: NOTHING SHOWN`);
  process.exit(0);
}
const answer = a.artifacts.answer;
const cites = answer.citations.map((c: any) => `${c.recordId} v${c.version}`).join(', ');

// 3c. Then the supervisor. INPUT_REQUIRED is a pause, not a failure: keep the ids so we can resume.
const s = await send(supervisor.client, 'Supervisor', userMessage({ questionId: id, text: answer.text, confidence: answer.confidence }));
if (s.state === 'INPUT_REQUIRED') {
  mkdirSync('.state', { recursive: true });
  writeFileSync('.state/paused.json', JSON.stringify({ id, text: answer.text, cites, taskId: s.taskId, contextId: s.contextId }));
  console.log(`Paused. Supervisor task ${s.taskId.slice(0, 8)} is waiting. Run: npm run approve -- Kiran`);
} else if (s.state === 'COMPLETED') {
  console.log(`Panel ${id}: SHOWN · ${answer.text} [${cites}]`);
} else {
  console.log(`Panel ${id}: NOTHING SHOWN (supervisor ${s.state})`);
}
