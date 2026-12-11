// npm run panel -- D3
// The agent-assist panel's backend (Vyom's panel team, TypeScript). It knows nothing about Python or Java:
// it reads two Agent Cards and sends A2A messages.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { connect, send, userMessage, PLANS_URL, SUPERVISOR_URL } from './a2a.js';

const id = process.argv[2] ?? 'D3';
const question = JSON.parse(readFileSync('data/questions.json', 'utf8'))[id]?.question;
if (!question) throw new Error(`Unknown question ${id}. Try D1, D2, D3, D7 or T1.`);
console.log(`${id}: ${question}`);

// TODO 3a: connect() to PLANS_URL and SUPERVISOR_URL first. If either fails: print UNAVAILABLE (nothing was sent), exit 1.
// TODO 3b: send() { questionId, question } to Plans. Anything but COMPLETED: stop, NOTHING SHOWN. The supervisor is never asked.
// TODO 3c: send() { questionId, text, confidence } from the answer artifact to the Supervisor.
//          INPUT_REQUIRED -> save { id, text, cites, taskId, contextId } in .state/paused.json, tell the user to run npm run approve -- Kiran
//          COMPLETED      -> SHOWN · <text> [<cites>]
console.log('TODO 3a-3c: the panel is not written yet (git switch live/3-ts-panel for the finished step)');
