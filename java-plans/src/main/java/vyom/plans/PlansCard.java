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
        return AgentCard.builder()
                .name("Plan Answer Agent")
                .description("Vyom Catalogue team. Answers plan questions from the catalogue and cites the record.")
                .version("1.0.0")
                .supportedInterfaces(List.of(new AgentInterface("JSONRPC", "http://localhost:4201")))
                .capabilities(AgentCapabilities.builder().streaming(true).build())
                .defaultInputModes(List.of("application/json", "text/plain"))
                .defaultOutputModes(List.of("application/json"))
                .skills(List.of(AgentSkill.builder()
                        .id("answer-plan-question")
                        .name("Answer a plan question")
                        .description("A cited answer with a confidence, or REJECTED when no record backs it or it is out of scope.")
                        .tags(List.of("plans", "grounded"))
                        .examples(List.of("{\"question\":\"What's the monthly data on postpaid 599?\"}"))
                        .build()))
                .build();
    }
}
