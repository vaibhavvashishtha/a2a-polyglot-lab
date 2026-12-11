// Small helpers around the official A2A JavaScript SDK, so the live-coded files stay short.
import { randomUUID } from 'node:crypto';
import { ClientFactory, type Client } from '@a2a-js/sdk/client';
import { Role, TaskState, taskStateToJSON, type Message, type Part } from '@a2a-js/sdk';

export const PLANS_URL = process.env.PLANS_URL ?? 'http://localhost:4201';
export const SUPERVISOR_URL = process.env.SUPERVISOR_URL ?? 'http://localhost:4200';
const UI_URL = process.env.UI_URL ?? process.env.DASHBOARD_URL ?? 'http://localhost:4300';
const RUN = `${process.argv.slice(1).map((a) => a.split('/').pop()).join(' ')} · pid ${process.pid}`;
const agents = new WeakMap<Client, { name: string; url: string }>();

/** Tells the control room (npm run ui, port 4300) what just happened. Silent and instant when it isn't running. */
async function emit(event: object): Promise<void> {
  try {
    await fetch(`${UI_URL}/api/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...event, source: 'panel', run: RUN, at: Date.now() }),
      signal: AbortSignal.timeout(300),
    });
  } catch {
    // no control room running: nothing to do
  }
}

/** Reads the Agent Card at <url>/.well-known/agent-card.json and returns a client for it. */
export async function connect(url: string): Promise<{ client: Client; name: string }> {
  try {
    const client = await new ClientFactory().createFromUrl(url);
    const card = await client.getAgentCard();
    agents.set(client, { name: card.name, url });
    await emit({ type: 'card', agent: card.name, url, card });
    return { client, name: card.name };
  } catch (err) {
    await emit({ type: 'unreachable', url, error: (err as Error).message });
    throw new Error(`${url} is not answering (${(err as Error).message}). Is terminal 1 running?`);
  }
}

export function dataPart(value: object): Part {
  return { content: { $case: 'data', value }, metadata: undefined, filename: '', mediaType: 'application/json' };
}

/** A user message carrying one JSON data part; pass taskId and contextId to continue a paused task. */
export function userMessage(data: object, ids: { taskId?: string; contextId?: string } = {}): Message {
  return {
    messageId: randomUUID(),
    role: Role.ROLE_USER,
    parts: [dataPart(data)],
    taskId: ids.taskId ?? '',
    contextId: ids.contextId ?? '',
    extensions: [],
    metadata: {},
    referenceTaskIds: [],
  };
}

export interface Outcome {
  state: string;
  taskId: string;
  contextId: string;
  artifacts: Record<string, any>;
  text: string;
}

function partsText(parts: Part[] | undefined): string {
  return (parts ?? []).filter((p) => p.content?.$case === 'text').map((p) => p.content!.value).join(' ');
}

function partsData(parts: Part[] | undefined): any {
  return (parts ?? []).find((p) => p.content?.$case === 'data')?.content?.value;
}

const short = (state: TaskState) => taskStateToJSON(state).replace('TASK_STATE_', '');

/** Terminal (it's over) or interrupted (it's waiting for us): either way, stop reading the stream. */
const STOP = new Set(['COMPLETED', 'FAILED', 'REJECTED', 'CANCELED', 'INPUT_REQUIRED', 'AUTH_REQUIRED']);

/** Sends one message with SendStreamingMessage and prints each event as it arrives. */
export async function send(client: Client, label: string, message: Message): Promise<Outcome> {
  const out: Outcome = { state: 'UNKNOWN', taskId: '', contextId: '', artifacts: {}, text: '' };
  const t0 = Date.now();
  const at = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`;
  const agent = agents.get(client)?.name ?? label.trim();
  const ids = { taskId: message.taskId, contextId: message.contextId };
  await emit({ type: 'send', agent, data: partsData(message.parts), ...ids });
  const stream = client.sendMessageStream({ tenant: '', message, configuration: undefined, metadata: {} });
  for await (const event of stream as AsyncIterable<any>) {
    const p = event.payload;
    if (p?.$case === 'task') {
      Object.assign(out, { taskId: p.value.id, contextId: p.value.contextId, state: short(p.value.status.state) });
      console.log(`  ${label}  ${at()}  task ${p.value.id.slice(0, 8)}  ${out.state}`);
      await emit({ type: 'status', agent, taskId: out.taskId, contextId: out.contextId, state: out.state, text: '' });
    } else if (p?.$case === 'statusUpdate') {
      out.state = short(p.value.status.state);
      out.taskId ||= p.value.taskId;
      out.contextId ||= p.value.contextId;
      out.text = partsText(p.value.status.message?.parts);
      console.log(`  ${label}  ${at()}  ${out.state.padEnd(14)} ${out.text}`);
      await emit({ type: 'status', agent, taskId: out.taskId, contextId: out.contextId, state: out.state, text: out.text });
      if (STOP.has(out.state)) break;
    } else if (p?.$case === 'artifactUpdate') {
      const a = p.value.artifact;
      out.artifacts[a.name] = partsData(a.parts);
      console.log(`  ${label}  ${at()}  artifact ${a.name} ${JSON.stringify(out.artifacts[a.name])}`);
      await emit({ type: 'artifact', agent, taskId: p.value.taskId, name: a.name, data: out.artifacts[a.name] });
    } else if (p?.$case === 'message') {
      out.state = 'MESSAGE';
      out.text = partsText(p.value.parts);
      console.log(`  ${label}  ${at()}  message: ${out.text}`);
      await emit({ type: 'message', agent, text: out.text });
    }
  }
  return out;
}
