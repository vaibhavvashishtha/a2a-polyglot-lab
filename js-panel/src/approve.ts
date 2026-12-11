// npm run approve -- Kiran: a supervisor approves the paused answer (same taskId, same contextId).
// npm run approve -- Kiran --reject: the supervisor rejects it instead, and nothing is shown.
import { readFileSync, rmSync } from 'node:fs';
import { connect, send, userMessage, SUPERVISOR_URL } from './a2a.js';

const by = process.argv[2] ?? 'Kiran';
const approve = !process.argv.includes('--reject');
const paused = JSON.parse(readFileSync('.state/paused.json', 'utf8'));
const supervisor = await connect(SUPERVISOR_URL);
const s = await send(supervisor.client, 'Supervisor', userMessage({ approve, by }, paused));
console.log(s.taskId === paused.taskId ? `  same task as before, resumed` : `  (a new task: the old one was not found)`);
rmSync('.state/paused.json');
if (s.state === 'COMPLETED') console.log(`Panel ${paused.id}: SHOWN (approved by ${by}) · ${paused.text} [${paused.cites}]`);
else console.log(`Panel ${paused.id}: NOTHING SHOWN (supervisor ${s.state})`);
