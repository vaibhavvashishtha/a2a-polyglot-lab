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
                // TODO 2b-1: a new task? submit(). Read the data part with firstData(...)
                // TODO 2c: resumed (a supervisor's reply)? approve -> addArtifact(decision APPROVED) + complete(), else reject()
                // TODO 2b-2: confidence < THRESHOLD -> requiresInput(message saying a supervisor must approve), return
                //            otherwise startWork(), addArtifact(decision SHOWN), complete()
                throw new UnsupportedOperationError();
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
