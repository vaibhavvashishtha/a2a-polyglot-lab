// npm run dashboard: a live view of the agents talking (http://localhost:4300).
// It watches: every npm run panel / approve sends its A2A events here (see emit() in js-panel/src/a2a.ts).
// Its buttons run the same commands you type, so what you see is what the terminal does.
// Local only: binds 127.0.0.1, runs a fixed list of commands, never anything typed in the page.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.DASHBOARD_PORT ?? 4300);
const AGENTS = [
  { key: 'plans', url: process.env.PLANS_URL ?? 'http://localhost:4201', stack: 'Python', team: 'Catalogue team' },
  { key: 'supervisor', url: process.env.SUPERVISOR_URL ?? 'http://localhost:4200', stack: 'Java', team: 'Care Operations' },
];
const QUESTIONS = JSON.parse(readFileSync(join(ROOT, 'data/questions.json'), 'utf8'));
const RUNS = {
  ...Object.fromEntries(Object.keys(QUESTIONS).filter((k) => !k.startsWith('_')).map((id) => [`panel ${id}`, ['js-panel/src/panel.ts', id]])),
  'approve Kiran': ['js-panel/src/approve.ts', 'Kiran'],
  'reject Kiran': ['js-panel/src/approve.ts', 'Kiran', '--reject'],
  'outage D3': ['js-panel/src/panel.ts', 'D3'],
};

const history = [];
const clients = new Set();
function broadcast(event) {
  history.push(event);
  if (history.length > 1000) history.shift();
  for (const res of clients) res.write(`data: ${JSON.stringify(event)}\n\n`);
}

async function cards() {
  return Promise.all(AGENTS.map(async (a) => {
    try {
      const res = await fetch(`${a.url}/.well-known/agent-card.json`, { signal: AbortSignal.timeout(800) });
      return { ...a, up: true, card: await res.json() };
    } catch {
      return { ...a, up: false };
    }
  }));
}

function run(name) {
  const args = RUNS[name];
  if (!args) return false;
  const env = { ...process.env, DASHBOARD_URL: `http://127.0.0.1:${PORT}` };
  if (name.startsWith('outage')) env.PLANS_URL = 'http://localhost:4299';
  const runId = `${name} · ${new Date().toLocaleTimeString()}`;
  broadcast({ type: 'run-start', name, cmd: `${name.startsWith('outage') ? 'PLANS_URL=http://localhost:4299 ' : ''}npm run ${args[0].includes('approve') ? 'approve' : 'panel'} -- ${args.slice(1).join(' ')}`, runId, at: Date.now() });
  const child = spawn(join(ROOT, 'node_modules/.bin/tsx'), args, { cwd: ROOT, env });
  const lines = (chunk) => chunk.toString().split('\n').filter((l) => l.trim()).forEach((line) => broadcast({ type: 'console', line, runId, at: Date.now() }));
  child.stdout.on('data', lines);
  child.stderr.on('data', lines);
  child.on('exit', (code) => broadcast({ type: 'run-end', runId, code, at: Date.now() }));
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
  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(readFileSync(join(ROOT, 'dashboard/index.html')));
  }
  if (req.method === 'GET' && url.pathname === '/api/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    for (const e of history) res.write(`data: ${JSON.stringify(e)}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/cards') return json(200, await cards());
  if (req.method === 'GET' && url.pathname === '/api/runs') return json(200, { runs: Object.keys(RUNS), questions: QUESTIONS });
  if (req.method === 'GET' && url.pathname === '/api/history') return json(200, history);
  if (req.method === 'POST' && url.pathname === '/api/events') { broadcast(await body(req)); return json(200, { ok: true }); }
  if (req.method === 'POST' && url.pathname === '/api/run') {
    const { name } = await body(req);
    return run(name) ? json(202, { started: name }) : json(400, { error: 'unknown run' });
  }
  if (req.method === 'POST' && url.pathname === '/api/clear') { history.length = 0; broadcast({ type: 'clear', at: Date.now() }); return json(200, { ok: true }); }
  json(404, { error: 'not found' });
}).listen(PORT, '127.0.0.1', () => console.log(`A2A dashboard on http://localhost:${PORT}  (agents: npm run agents in another terminal)`));
