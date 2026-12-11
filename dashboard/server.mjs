// npm run ui: the A2A control room (http://localhost:4300). Start it before you write any agent code.
//
// It knows no agent code. It only speaks the protocol:
//   1. Discovery: every 1.5 s it reads <url>/.well-known/agent-card.json for each watched URL. An agent appears the
//      moment its card is served, and goes grey when it stops.
//   2. Client: its buttons send A2A messages (SendStreamingMessage) to any agent it found, and reply on a paused task.
//   3. Observer: the panel (js-panel/src/a2a.ts) reports each A2A event it sees to /api/events.
// Local only: binds 127.0.0.1, watches only localhost URLs, and runs a fixed list of npm commands.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ClientFactory } from '@a2a-js/sdk/client';
import { Role, taskStateToJSON } from '@a2a-js/sdk';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.UI_PORT ?? 4300);
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}(\/[\w\-./?=&%]*)?$/;

// The URLs to watch: the two agents of today's session, and stretch S1's Promotions Agent. Add more from the page.
const watched = new Map();
for (const url of [process.env.PLANS_URL ?? 'http://localhost:4201', process.env.SUPERVISOR_URL ?? 'http://localhost:4200', process.env.PROMOTIONS_URL ?? 'http://localhost:4203']) {
  watched.set(url, { url, up: false, card: null, sig: '' });
}
const cardUrl = (url) => (url.includes('/.well-known/') ? url : `${url.replace(/\/$/, '')}/.well-known/agent-card.json`);

const QUESTIONS = JSON.parse(readFileSync(join(ROOT, 'data/questions.json'), 'utf8'));
const RUNS = {
  ...Object.fromEntries(Object.keys(QUESTIONS).filter((k) => !k.startsWith('_')).map((id) => [`panel ${id}`, ['panel', '--', id]])),
  'approve Kiran': ['approve', '--', 'Kiran'],
  'reject Kiran': ['approve', '--', 'Kiran', '--reject'],
  'outage D3': ['panel', '--', 'D3'],
};

const history = [];
const clients = new Set();
function broadcast(event) {
  event.at ??= Date.now();
  history.push(event);
  if (history.length > 2000) history.shift();
  for (const res of clients) res.write(`data: ${JSON.stringify(event)}\n\n`);
}

// 1. Discovery ------------------------------------------------------------------------------------------------
async function poll() {
  await Promise.all([...watched.values()].map(async (w) => {
    try {
      const res = await fetch(cardUrl(w.url), { signal: AbortSignal.timeout(800) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const card = await res.json();
      const sig = JSON.stringify(card);
      if (!w.up || sig !== w.sig) broadcast({ type: 'agent-up', url: w.url, card, changed: w.up });
      Object.assign(w, { up: true, card, sig });
    } catch {
      if (w.up) broadcast({ type: 'agent-down', url: w.url, name: w.card?.name });
      w.up = false;
    }
  }));
}
setInterval(poll, 1500);
poll();

// 2. Client ---------------------------------------------------------------------------------------------------
const part = (data, text) => (data !== undefined
  ? { content: { $case: 'data', value: data }, metadata: undefined, filename: '', mediaType: 'application/json' }
  : { content: { $case: 'text', value: text }, metadata: undefined, filename: '', mediaType: 'text/plain' });
const partsText = (parts) => (parts ?? []).filter((p) => p.content?.$case === 'text').map((p) => p.content.value).join(' ');
const partsData = (parts) => (parts ?? []).find((p) => p.content?.$case === 'data')?.content?.value;
const short = (s) => taskStateToJSON(s).replace('TASK_STATE_', '');
const STOP = new Set(['COMPLETED', 'FAILED', 'REJECTED', 'CANCELED', 'INPUT_REQUIRED', 'AUTH_REQUIRED']);

async function sendFromUi({ url, data, text, taskId = '', contextId = '' }) {
  const w = watched.get(url);
  const agent = w?.card?.name ?? url;
  const run = `control room · ${new Date().toLocaleTimeString()}`;
  const base = { agent, url, source: 'ui', run };
  try {
    const client = url.includes('/.well-known/') ? await new ClientFactory().createFromUrl(url, '') : await new ClientFactory().createFromUrl(url);
    const message = { messageId: randomUUID(), role: Role.ROLE_USER, parts: [part(data, text)], taskId, contextId, extensions: [], metadata: {}, referenceTaskIds: [] };
    broadcast({ ...base, type: 'send', data: data ?? text, taskId, contextId });
    let state = '';
    let ids = { taskId, contextId };
    for await (const event of client.sendMessageStream({ tenant: '', message, configuration: undefined, metadata: {} })) {
      const p = event.payload;
      if (p?.$case === 'task') {
        ids = { taskId: p.value.id, contextId: p.value.contextId };
        state = short(p.value.status.state);
        broadcast({ ...base, ...ids, type: 'status', state, text: partsText(p.value.status.message?.parts) });
        if (STOP.has(state)) break;
      } else if (p?.$case === 'statusUpdate') {
        ids = { taskId: p.value.taskId || ids.taskId, contextId: p.value.contextId || ids.contextId };
        state = short(p.value.status.state);
        broadcast({ ...base, ...ids, type: 'status', state, text: partsText(p.value.status.message?.parts), data: partsData(p.value.status.message?.parts) });
        if (STOP.has(state)) break;
      } else if (p?.$case === 'artifactUpdate') {
        broadcast({ ...base, ...ids, type: 'artifact', name: p.value.artifact.name, data: partsData(p.value.artifact.parts) ?? partsText(p.value.artifact.parts) });
      } else if (p?.$case === 'message') {
        broadcast({ ...base, type: 'message', text: partsText(p.value.parts) });
      }
    }
  } catch (err) {
    broadcast({ ...base, type: 'error', error: String(err?.message ?? err).slice(0, 300) });
  }
}

// Terminal commands (the panel, step 3), so the room can watch them from the page too.
function run(name) {
  const args = RUNS[name];
  if (!args) return false;
  const env = { ...process.env, UI_URL: `http://127.0.0.1:${PORT}` };
  if (name.startsWith('outage')) env.PLANS_URL = 'http://localhost:4299';
  const runId = `${name} · ${new Date().toLocaleTimeString()}`;
  broadcast({ type: 'run-start', name, cmd: `${name.startsWith('outage') ? 'PLANS_URL=http://localhost:4299 ' : ''}npm run ${args.join(' ')}`, runId });
  const child = spawn('npm', ['run', '-s', ...args], { cwd: ROOT, env });
  const lines = (chunk) => chunk.toString().split('\n').filter((l) => l.trim()).forEach((line) => broadcast({ type: 'console', line, runId }));
  child.stdout.on('data', lines);
  child.stderr.on('data', lines);
  child.on('exit', (code) => broadcast({ type: 'run-end', runId, code }));
  return true;
}

function body(req) {
  return new Promise((resolve) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch { resolve({}); } });
  });
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const json = (code, value) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(value)); };
  const route = `${req.method} ${url.pathname}`;
  if (route === 'GET /') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(readFileSync(join(ROOT, 'dashboard/index.html')));
  }
  if (route === 'GET /api/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    for (const e of history) res.write(`data: ${JSON.stringify(e)}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (route === 'GET /api/agents') return json(200, [...watched.values()].map(({ url, up, card }) => ({ url, up, card })));
  if (route === 'GET /api/setup') return json(200, { runs: Object.keys(RUNS), questions: QUESTIONS });
  if (route === 'GET /api/history') return json(200, history);
  if (route === 'POST /api/events') { broadcast({ source: 'panel', ...(await body(req)) }); return json(200, { ok: true }); }
  if (route === 'POST /api/watch') {
    const { url: u } = await body(req);
    if (typeof u !== 'string' || !LOCAL.test(u)) return json(400, { error: 'only http://localhost:<port> URLs' });
    if (!watched.has(u)) watched.set(u, { url: u, up: false, card: null, sig: '' });
    poll();
    return json(200, { watching: [...watched.keys()] });
  }
  if (route === 'POST /api/send') {
    const b = await body(req);
    if (!watched.get(b.url)?.up) return json(400, { error: 'no agent is serving a card at that URL' });
    if (b.data === undefined && typeof b.text !== 'string') return json(400, { error: 'send data (JSON) or text' });
    sendFromUi(b);
    return json(202, { sent: true });
  }
  if (route === 'POST /api/run') {
    const { name } = await body(req);
    return run(name) ? json(202, { started: name }) : json(400, { error: 'unknown run' });
  }
  if (route === 'POST /api/clear') {
    history.length = 0;
    broadcast({ type: 'clear' });
    for (const w of watched.values()) if (w.up) broadcast({ type: 'agent-up', url: w.url, card: w.card, changed: false });
    return json(200, { ok: true });
  }
  json(404, { error: 'not found' });
}).listen(PORT, '127.0.0.1', () => console.log(`A2A control room on http://localhost:${PORT}  (watching ${[...watched.keys()].join(', ')})`));
