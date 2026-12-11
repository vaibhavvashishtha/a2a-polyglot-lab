package vyom.supervisor;

import java.util.List;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Produces;

import org.a2aproject.sdk.server.PublicAgentCard;
import org.a2aproject.sdk.spec.AgentCapabilities;
import org.a2aproject.sdk.spec.AgentCard;
import org.a2aproject.sdk.spec.AgentInterface;
import org.a2aproject.sdk.spec.AgentSkill;

/** 2a. The Agent Card: who I am, what I can do, where to reach me. */
@ApplicationScoped
public class SupervisorCard {

    @Produces
    @PublicAgentCard
    public AgentCard card() {
        // TODO 2a: AgentCard.builder()
        //   .name("Supervisor Agent").version("1.0.0")
        //   .supportedInterfaces(List.of(new AgentInterface("JSONRPC", "http://localhost:4200")))
        //   .capabilities(streaming on), input/output modes application/json
        //   .skills(one AgentSkill: id "review-answer", with an example) .build()
        throw new UnsupportedOperationException("TODO 2a: the Supervisor Agent's card (npm run step -- java-2a)");
    }
}
