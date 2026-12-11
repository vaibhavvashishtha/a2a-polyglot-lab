// Plan Answer Agent (Vyom's Catalogue team, TypeScript track). An A2A server on port 4201.
// The same card and the same rule as the Python Plan Answer Agent, so any panel can talk to either one.
//   1a  the Agent Card   (who I am, what I can do, where to reach me)          branch track/ts-1a
//   1c  serve it         (card route + JSON-RPC route)                          branch track/ts-1c
//   1b  the executor     (question in -> task -> cited answer -> COMPLETED, or REJECTED)   branch track/ts-1b
// Pre-built for you: agent-kit.ts (card, skill, serve, Updater) and plan-answers.ts (the Session 7 rule).
import { card, dataOf, serve, skill, textOf, Updater, type ExecutionEventBus, type RequestContext } from './agent-kit.js';
import { answer } from './plan-answers.js';

const PORT = Number(process.env.PLANS_PORT ?? 4201);

// --- 1a. The Agent Card ------------------------------------------------------
// TODO 1a: planCard = card({ name, description, version, port, input, skills: [skill(...)] })
export const planCard = null;

// --- 1b. The executor: where the agent does its work -------------------------
const executor = {
  async execute(ctx: RequestContext, bus: ExecutionEventBus) {
    // TODO 1b: new Updater(ctx, bus), read the question, startWork, answer(question), addArtifact, complete or reject
    throw new Error('TODO 1b: the executor is not written yet');
  },
  async cancelTask() {
    throw new Error('Answers take under a second; nothing to cancel.');
  },
};

// --- 1c. Serve it ------------------------------------------------------------
// TODO 1c: serve(planCard, executor, PORT, 'Plan Answer Agent')
console.log('TODO 1c: the Plan Answer Agent is not served yet (npm run step -- track/ts-1c for the finished step)', !!executor);
