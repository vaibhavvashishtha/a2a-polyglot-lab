package vyom.supervisor;

import java.util.List;
import java.util.Map;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Produces;

import org.a2aproject.sdk.server.agentexecution.AgentExecutor;
import org.a2aproject.sdk.server.agentexecution.RequestContext;
import org.a2aproject.sdk.server.tasks.AgentEmitter;
import org.a2aproject.sdk.spec.A2AError;
import org.a2aproject.sdk.spec.DataPart;
import org.a2aproject.sdk.spec.Message;
import org.a2aproject.sdk.spec.Part;
import org.a2aproject.sdk.spec.TextPart;
import org.a2aproject.sdk.spec.UnsupportedOperationError;

/** 2b. The executor: Care Operations' rule, behind the protocol. */
@ApplicationScoped
public class SupervisorExecutor {

    static final double THRESHOLD = 0.7;   // from Session 7's threshold sweep (docs/s7/threshold.md)

    @Produces
    public AgentExecutor executor() {
        return new AgentExecutor() {
            @Override
            public void execute(RequestContext context, AgentEmitter emitter) throws A2AError {
                boolean resumed = context.getTask() != null;      // a supervisor's reply on a paused task?
                if (!resumed) {
                    emitter.submit();
                }
                Map<?, ?> data = firstData(context.getMessage().parts());

                // 2c. The supervisor's decision arrives as the next message on the same task.
                if (resumed) {
                    String by = String.valueOf(data.get("by"));
                    if (!Boolean.TRUE.equals(data.get("approve"))) {
                        emitter.reject(say(emitter, "Supervisor " + by + " rejected the answer. Nothing is shown."));
                        return;
                    }
                    emitter.addArtifact(List.of(new DataPart(Map.of("status", "APPROVED", "approvedBy", by))), null, "decision", null);
                    emitter.complete(say(emitter, "Approved by " + by + ". Shown on the panel."));
                    return;
                }

                double confidence = ((Number) data.get("confidence")).doubleValue();
                if (confidence < THRESHOLD) {   // not a failure: pause the same task until a person decides
                    emitter.requiresInput(emitter.newAgentMessage(List.of(
                            new TextPart(String.format("Confidence %.2f is below %.2f. A supervisor must approve it: send {\"approve\": true, \"by\": name} on this task.", confidence, THRESHOLD)),
                            new DataPart(Map.of("questionId", String.valueOf(data.get("questionId")), "threshold", THRESHOLD))), null));
                    return;
                }

                emitter.startWork(say(emitter, String.format("Confidence %.2f is at or above %.2f", confidence, THRESHOLD)));
                emitter.addArtifact(List.of(new DataPart(Map.of("status", "SHOWN"))), null, "decision", null);
                emitter.complete(say(emitter, "Shown on the panel."));
            }

            @Override
            public void cancel(RequestContext context, AgentEmitter emitter) throws A2AError {
                throw new UnsupportedOperationError();
            }
        };
    }

    /** A one-line agent message. */
    static Message say(AgentEmitter emitter, String text) {
        return emitter.newAgentMessage(List.of(new TextPart(text)), null);
    }

    static Map<?, ?> firstData(List<Part<?>> parts) {
        for (Part<?> p : parts) {
            if (p instanceof DataPart d && d.data() instanceof Map<?, ?> m) {
                return m;
            }
        }
        throw new IllegalArgumentException("Send a data part, e.g. {\"questionId\":\"D3\",\"text\":\"…\",\"confidence\":0.9}");
    }
}
