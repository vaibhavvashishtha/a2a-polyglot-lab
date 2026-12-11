// npm run lg:card: prints the A2A Agent Card URL of the "plans" graph served by `npm run lg:dev` (port 4202).
const base = process.env.LG_URL ?? 'http://localhost:4202';
try {
  const res = await fetch(`${base}/assistants/search`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ graph_id: 'plans' }),
  });
  const [assistant] = await res.json();
  console.log(`${base}/.well-known/agent-card.json?assistant_id=${assistant.assistant_id}`);
} catch {
  console.error(`✗ Nothing on ${base}. Start it first: npm run lg:dev`);
  process.exit(1);
}
