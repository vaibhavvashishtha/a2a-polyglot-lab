// Small helpers around the official A2A JavaScript SDK server, so the live-coded agents stay short (TypeScript track).
// The same jobs as Python's TaskUpdater and Java's AgentEmitter: publish a task, status updates and artifacts.
import { randomUUID } from 'node:crypto';
import express from 'express';
import { AGENT_CARD_PATH, Role, TaskState, type AgentCard, type Message, type Part } from '@a2a-js/sdk';
import { AgentEvent, DefaultRequestHandler, InMemoryTaskStore, type AgentExecutor, type ExecutionEventBus, type RequestContext } from '@a2a-js/sdk/server';
import { agentCardHandler, jsonRpcHandler, UserBuilder } from '@a2a-js/sdk/server/express';

export { TaskState, type AgentCard, type ExecutionEventBus, type RequestContext };

export const text = (value: string): Part => ({ content: { $case: 'text', value }, metadata: undefined, filename: '', mediaType: 'text/plain' });
export const data = (value: object): Part => ({ content: { $case: 'data', value }, metadata: undefined, filename: '', mediaType: 'application/json' });

/** The first JSON data part of the incoming message, or {} when there is none. */
export function dataOf(ctx: RequestContext): any {
  return ctx.userMessage.parts.find((p) => p.content?.$case === 'data')?.content?.value ?? {};
}

/** The text parts of the incoming message, joined. */
export function textOf(ctx: RequestContext): string {
  return ctx.userMessage.parts.filter((p) => p.content?.$case === 'text').map((p) => p.content!.value as string).join(' ');
}

/** Publishes one task's events: the TypeScript twin of Python's TaskUpdater. */
export class Updater {
  constructor(private ctx: RequestContext, private bus: ExecutionEventBus) {
    // Every turn starts with the task itself: a new one (SUBMITTED), or the paused one we are resuming.
    bus.publish(AgentEvent.task(ctx.task ?? {
      id: ctx.taskId, contextId: ctx.contextId, artifacts: [], history: [ctx.userMessage], metadata: {},
      status: { state: TaskState.TASK_STATE_SUBMITTED, timestamp: new Date().toISOString(), message: undefined },
    }));
  }

  private say(parts: Part[]): Message {
    return { messageId: randomUUID(), role: Role.ROLE_AGENT, parts, taskId: this.ctx.taskId, contextId: this.ctx.contextId, extensions: [], metadata: {}, referenceTaskIds: [] };
  }

  private status(state: TaskState, parts: Part[]): void {
    const status = { state, timestamp: new Date().toISOString(), message: this.say(parts) };
    this.bus.publish(AgentEvent.statusUpdate({ taskId: this.ctx.taskId, contextId: this.ctx.contextId, status, metadata: {} }));
  }

  startWork(say: string) { this.status(TaskState.TASK_STATE_WORKING, [text(say)]); }
  complete(say: string) { this.status(TaskState.TASK_STATE_COMPLETED, [text(say)]); this.bus.finished(); }
  reject(say: string) { this.status(TaskState.TASK_STATE_REJECTED, [text(say)]); this.bus.finished(); }
  failed(say: string) { this.status(TaskState.TASK_STATE_FAILED, [text(say)]); this.bus.finished(); }
  requiresInput(...parts: Part[]) { this.status(TaskState.TASK_STATE_INPUT_REQUIRED, parts); this.bus.finished(); }

  addArtifact(name: string, value: object) {
    const artifact = { artifactId: randomUUID(), name, description: '', parts: [data(value)], metadata: undefined, extensions: [] };
    this.bus.publish(AgentEvent.artifactUpdate({ taskId: this.ctx.taskId, contextId: this.ctx.contextId, artifact, lastChunk: true, append: false, metadata: undefined }));
  }
}

/** Builds a full A2A v1.0 card from the few fields we type in class. Anything left out gets a safe default. */
export function card(c: { name: string; description: string; version?: string; port?: number; input?: string[]; skills?: AgentCard['skills'] }): AgentCard {
  return {
    name: c.name, description: c.description, version: c.version ?? '0.0.0',
    supportedInterfaces: c.port ? [{ url: `http://localhost:${c.port}/`, protocolBinding: 'JSONRPC', tenant: '', protocolVersion: '1.0' }] : [],
    capabilities: { streaming: true, pushNotifications: false, extensions: [], extendedAgentCard: false },
    defaultInputModes: c.input ?? ['application/json'], defaultOutputModes: ['application/json'],
    skills: (c.skills ?? []).map((s) => ({ ...s, inputModes: [], outputModes: [], securityRequirements: [] })),
    securitySchemes: {}, securityRequirements: [], signatures: [], documentationUrl: '', provider: undefined, iconUrl: '',
  } as AgentCard;
}

export function skill(id: string, name: string, description: string, tags: string[], example: string) {
  return { id, name, description, tags, examples: [example] } as AgentCard['skills'][number];
}

/** Serves the card at /.well-known/agent-card.json and JSON-RPC at /. */
export function serve(agentCard: AgentCard, executor: AgentExecutor, port: number, label: string): void {
  const handler = new DefaultRequestHandler(agentCard, new InMemoryTaskStore(), executor);
  const app = express();
  app.use(`/${AGENT_CARD_PATH}`, agentCardHandler({ agentCardProvider: handler }));
  app.use(jsonRpcHandler({ requestHandler: handler, userBuilder: UserBuilder.noAuthentication }));
  app.listen(port, '127.0.0.1', () => console.log(`${label} (TypeScript) on http://localhost:${port}  card: /.well-known/agent-card.json`));
}
