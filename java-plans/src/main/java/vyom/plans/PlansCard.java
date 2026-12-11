package vyom.plans;

import java.util.List;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Produces;

import org.a2aproject.sdk.server.PublicAgentCard;
import org.a2aproject.sdk.spec.AgentCapabilities;
import org.a2aproject.sdk.spec.AgentCard;
import org.a2aproject.sdk.spec.AgentInterface;
import org.a2aproject.sdk.spec.AgentSkill;

/** 1a. The Agent Card: who I am, what I can do, where to reach me. Quarkus serves it at /.well-known/agent-card.json. */
@ApplicationScoped
public class PlansCard {

    @Produces
    @PublicAgentCard
    public AgentCard card() {
        // TODO 1a: AgentCard.builder()
        //   .name("Plan Answer Agent").version("1.0.0")
        //   .supportedInterfaces(List.of(new AgentInterface("JSONRPC", "http://localhost:4201")))
        //   .capabilities(streaming on), input application/json and text/plain, output application/json
        //   .skills(one AgentSkill: id "answer-plan-question", with an example) .build()
        throw new UnsupportedOperationException("TODO 1a: the Plan Answer Agent's card (npm run step -- track/java-1a)");
    }
}
