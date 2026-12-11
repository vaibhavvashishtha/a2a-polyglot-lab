package vyom.plans;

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

/** 1b. The executor: question in -> task -> cited answer -> COMPLETED, or REJECTED. */
@ApplicationScoped
public class PlansExecutor {

    @Produces
    public AgentExecutor executor() {
        return new AgentExecutor() {
            @Override
            public void execute(RequestContext context, AgentEmitter emitter) throws A2AError {
                emitter.submit();
                String question = question(context.getMessage().parts());
                emitter.startWork(say(emitter, "Looking up the plan record"));

                Map<String, Object> result = PlanAnswers.answer(question);
                emitter.addArtifact(List.of(new DataPart(result)), null, "answer", null);
                if ("ANSWER".equals(result.get("outcome"))) {
                    emitter.complete(say(emitter, (String) result.get("text")));
                } else {
                    emitter.reject(say(emitter, (String) result.get("reason")));
                }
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

    /** The question from a data part {question: …}, or the text a person typed. */
    static String question(List<Part<?>> parts) {
        for (Part<?> p : parts) {
            if (p instanceof DataPart d && d.data() instanceof Map<?, ?> m && m.get("question") != null) {
                return String.valueOf(m.get("question"));
            }
        }
        StringBuilder text = new StringBuilder();
        for (Part<?> p : parts) {
            if (p instanceof TextPart t) {
                text.append(t.text()).append(' ');
            }
        }
        return text.toString().trim();
    }
}
