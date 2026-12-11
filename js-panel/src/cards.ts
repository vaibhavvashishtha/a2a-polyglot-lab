// npm run cards: discovery only. Reads each agent's card, prints who, where and what.
import { connect, PLANS_URL, SUPERVISOR_URL } from './a2a.js';

for (const url of [PLANS_URL, SUPERVISOR_URL]) {
  const { client } = await connect(url);
  const card = await client.getAgentCard();
  const where = card.supportedInterfaces.map((i) => `${i.url} (${i.protocolBinding} ${i.protocolVersion || '1.0'})`).join(', ');
  console.log(`${card.name} ${card.version}\n  talk to: ${where}\n  streaming: ${card.capabilities?.streaming ? 'yes' : 'no'}`);
  for (const s of card.skills) console.log(`  skill: ${s.id} · ${s.name}\n         example ${s.examples[0] ?? ''}`);
}
