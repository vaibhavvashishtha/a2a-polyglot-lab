// npm run agents: terminal 1. Starts the Python Plan Answer Agent (4201) and the Java Supervisor Agent (4200) together.
// npm run up: the same, plus the control room UI (4300). Ctrl+C stops all of them.
// Add --only plans or --only supervisor to start one. An agent whose code is still TODO prints why and stops; the rest keep running.
// Add --track ts, --track py or --track java to run both agents in one language (default: Python Plans + Java Supervisor).
import { spawn } from 'node:child_process';

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const track = process.argv.includes('--track') ? process.argv[process.argv.indexOf('--track') + 1] : '';
const PLANS = { ts: 'plans:ts', py: 'plans', java: 'plans:java' }[track] ?? 'plans';
const SUPERVISOR = { ts: 'supervisor:ts', py: 'supervisor:py', java: 'supervisor' }[track] ?? 'supervisor';
const agents = [
  { name: 'plans     ', color: 36, cmd: 'npm', args: ['run', '-s', PLANS] },
  { name: 'supervisor', color: 33, cmd: 'npm', args: ['run', '-s', SUPERVISOR] },
  ...(process.argv.includes('--ui') ? [{ name: 'ui        ', color: 35, cmd: 'npm', args: ['run', '-s', 'ui'] }] : []),
].filter((a) => !only || only.split(',').includes(a.name.trim()));

const children = agents.map((a) => {
  const child = spawn(a.cmd, a.args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  const tag = `\x1b[${a.color}m[${a.name}]\x1b[0m`;
  const print = (chunk) => {
    for (const line of chunk.toString().split('\n')) {
      if (line.trim() && !line.startsWith('Picked up ')) console.log(`${tag} ${line}`);
    }
  };
  child.stdout.on('data', print);
  child.stderr.on('data', print);
  child.on('exit', (code) => console.log(`${tag} stopped (${code ?? 'signal'})`));
  return child;
});

const stop = () => {
  for (const c of children) {
    try { process.kill(-c.pid, 'SIGTERM'); } catch {}
  }
  setTimeout(() => process.exit(0), 500);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
console.log(`Starting ${agents.map((a) => a.name.trim()).join(', ')}. Ctrl+C stops ${agents.length > 1 ? 'them all' : 'it'}.`);
