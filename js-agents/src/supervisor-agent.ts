// Supervisor Agent (Vyom's Care Operations team, TypeScript track). An A2A server on port 4200.
// The same card and the same rule as the Java Supervisor, so any panel can talk to either one.
//   2a  the Agent Card   (who I am, what I can do, where to reach me)          branch track/ts-2a
//   2b  the executor     (confident answer -> SHOWN; low confidence -> INPUT_REQUIRED, same task paused)   branch track/ts-2b
//   2c  resume           (the supervisor's {approve, by} arrives on the same task -> COMPLETED or REJECTED)   branch track/ts-2c
import { card, data, dataOf, serve, skill, text, Updater, type ExecutionEventBus, type RequestContext } from './agent-kit.js';

const PORT = Number(process.env.SUPERVISOR_PORT ?? 4200);
const THRESHOLD = 0.7; // from Session 7's threshold sweep

// --- 2a. The Agent Card ------------------------------------------------------
// TODO 2a: supervisorCard = card({ name, description, version, port, input, skills: [skill(...)] })
export const supervisorCard = null;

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
// TODO 2a: serve(supervisorCard, executor, PORT, 'Supervisor Agent')
console.log('TODO 2a: the Supervisor Agent is not served yet (npm run step -- track/ts-2a for the finished step)', !!executor, THRESHOLD);
