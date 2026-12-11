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
    const resumed = ctx.task !== undefined; // a supervisor's reply on a paused task?
    const task = new Updater(ctx, bus);
    const d = dataOf(ctx);
    if (resumed) {
      if (d.approve !== true) return task.reject(`Supervisor ${d.by} rejected the answer. Nothing is shown.`);
      task.addArtifact('decision', { status: 'APPROVED', approvedBy: String(d.by) });
      return task.complete(`Approved by ${d.by}. Shown on the panel.`);
    }
    const confidence = Number(d.confidence);
    if (confidence < THRESHOLD) { // not a failure: pause the same task until a person decides
      const ask = `Confidence ${confidence.toFixed(2)} is below ${THRESHOLD.toFixed(2)}. A supervisor must approve it: send {"approve": true, "by": name} on this task.`;
      return task.requiresInput(text(ask), data({ questionId: String(d.questionId), threshold: THRESHOLD }));
    }
    task.startWork(`Confidence ${confidence.toFixed(2)} is at or above ${THRESHOLD.toFixed(2)}`);
    task.addArtifact('decision', { status: 'SHOWN' });
    task.complete('Shown on the panel.');
  },
  async cancelTask() {
    throw new Error('Reviews take under a second; nothing to cancel.');
  },
};

// --- Serve it ----------------------------------------------------------------
serve(supervisorCard, executor, PORT, 'Supervisor Agent');
