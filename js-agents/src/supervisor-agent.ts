// Supervisor Agent (Vyom's Care Operations team, TypeScript track). An A2A server on port 4200.
// The same card and the same rule as the Java Supervisor, so any panel can talk to either one.
//   2a  the Agent Card   (who I am, what I can do, where to reach me)          branch track/ts-2a
//   2b  the executor     (confident answer -> SHOWN; low confidence -> INPUT_REQUIRED, same task paused)   branch track/ts-2b
//   2c  resume           (the supervisor's {approve, by} arrives on the same task -> COMPLETED or REJECTED)   branch track/ts-2c
import { card, data, dataOf, serve, skill, text, Updater, type ExecutionEventBus, type RequestContext } from './agent-kit.js';

const PORT = Number(process.env.SUPERVISOR_PORT ?? 4200);
const THRESHOLD = 0.7; // from Session 7's threshold sweep

// --- 2a. The Agent Card ------------------------------------------------------
export const supervisorCard = card({
  name: 'Supervisor Agent',
  description: 'Vyom Care Operations. Shows confident answers; holds the rest for a supervisor.',
  version: '1.0.0',
  port: PORT,
  skills: [skill('review-answer', 'Review an answer', 'Confidence 0.7 or more: shown. Lower: waits for a supervisor to approve.',
    ['care', 'human-in-the-loop'], '{"questionId":"D3","text":"Vyom Unlimited 5G gives 75 GB a month.","confidence":0.9}')],
});

// --- 2b. The executor: Care Operations' rule, behind the protocol ------------
const executor = {
  async execute(ctx: RequestContext, bus: ExecutionEventBus) {
    // TODO 2b: confidence >= THRESHOLD -> SHOWN and COMPLETED; below -> INPUT_REQUIRED (pause the same task)
    // TODO 2c: a reply on a paused task ({approve, by}) -> APPROVED and COMPLETED, or REJECTED
    throw new Error('TODO 2b: the executor is not written yet');
  },
  async cancelTask() {
    throw new Error('Reviews take under a second; nothing to cancel.');
  },
};

// --- Serve it ----------------------------------------------------------------
serve(supervisorCard, executor, PORT, 'Supervisor Agent');
