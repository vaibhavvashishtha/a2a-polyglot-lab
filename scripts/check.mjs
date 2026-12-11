// npm run check: what works right now? Reads each agent's card and sends it the card's own example, like the
// control room's buttons, then prints how each task ended. It never starts anything: run it next to npm run agents.
import { randomUUID } from 'node:crypto';
import { ClientFactory } from '@a2a-js/sdk/client';
import { Role, taskStateToJSON } from '@a2a-js/sdk';

const AGENTS = [process.env.PLANS_URL ?? 'http://localhost:4201', process.env.SUPERVISOR_URL ?? 'http://localhost:4200'];
const EXTRA = { 'answer-plan-question': [{ question: 'How much data per day on Unlimited 5G Max?' }], 'review-answer': [{ questionId: 'D7', text: 'Two plans match', confidence: 0.55 }] };

async function sendOnce(client, data, ids = {}) {
  const message = { messageId: randomUUID(), role: Role.ROLE_USER, parts: [{ content: { $case: 'data', value: data }, metadata: undefined, filename: '', mediaType: 'application/json' }],
    taskId: ids.taskId ?? '', contextId: ids.contextId ?? '', extensions: [], metadata: {}, referenceTaskIds: [] };
  let state = '', text = '', taskId = '', contextId = '';
  try {
    for await (const e of client.sendMessageStream({ tenant: '', message, configuration: undefined, metadata: {} })) {
      const p = e.payload;
      const st = p?.$case === 'task' ? p.value.status : p?.$case === 'statusUpdate' ? p.value.status : null;
      if (p?.$case === 'task') ({ id: taskId, contextId } = p.value);
      if (p?.$case === 'statusUpdate') { taskId ||= p.value.taskId; contextId ||= p.value.contextId; }
      if (st) {
        state = taskStateToJSON(st.state).replace('TASK_STATE_', '');
        text = (st.message?.parts ?? []).filter((x) => x.content?.$case === 'text').map((x) => x.content.value).join(' ');
        if (['COMPLETED', 'REJECTED', 'FAILED', 'CANCELED', 'INPUT_REQUIRED'].includes(state)) break;
      }
    }
  } catch (err) {
    return { state: 'ERROR', text: String(err.message ?? err).split('\n')[0].slice(0, 120) };
  }
  return { state, text, taskId, contextId };
}

for (const url of AGENTS) {
  let card;
  try {
    const res = await fetch(`${url}/.well-known/agent-card.json`, { signal: AbortSignal.timeout(1500) });
    card = await res.json();
  } catch {
    console.log(`✗ ${url}: no Agent Card (not started, or its card is still TODO)`);
    continue;
  }
  console.log(`✓ ${url}: ${card.name} ${card.version} · ${card.skills.map((s) => s.id).join(', ')}`);
  const client = await new ClientFactory().createFromUrl(url);
  for (const skill of card.skills) {
    const inputs = [...(skill.examples ?? []).map((ex) => { try { return JSON.parse(ex); } catch { return { question: ex }; } }), ...(EXTRA[skill.id] ?? [])];
    for (const data of inputs) {
      const r = await sendOnce(client, data);
      console.log(`    ${JSON.stringify(data).slice(0, 70).padEnd(72)} → ${r.state.padEnd(14)} ${r.text.slice(0, 90)}`);
      if (r.state === 'INPUT_REQUIRED') {
        const again = await sendOnce(client, { approve: true, by: 'Kiran' }, r);
        console.log(`    ${'reply on the same task: {"approve":true,"by":"Kiran"}'.padEnd(72)} → ${again.state.padEnd(14)} ${again.text.slice(0, 90)}`);
      }
    }
  }
}
