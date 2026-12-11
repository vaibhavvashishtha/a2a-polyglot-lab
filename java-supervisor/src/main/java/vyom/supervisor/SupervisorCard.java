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
        return AgentCard.builder()
                .name("Supervisor Agent")
                .description("Vyom Care Operations. Shows confident answers; holds the rest for a supervisor.")
                .version("1.0.0")
                .supportedInterfaces(List.of(new AgentInterface("JSONRPC", "http://localhost:4200")))
                .capabilities(AgentCapabilities.builder().streaming(true).build())
                .defaultInputModes(List.of("application/json"))
                .defaultOutputModes(List.of("application/json"))
                .skills(List.of(AgentSkill.builder()
                        .id("review-answer")
                        .name("Review an answer")
                        .description("Confidence 0.7 or more: shown. Lower: waits for a supervisor to approve.")
                        .tags(List.of("care", "human-in-the-loop"))
                        .examples(List.of("{\"questionId\":\"D3\",\"text\":\"Vyom Unlimited 5G gives 75 GB a month.\",\"confidence\":0.9}"))
                        .build()))
                .build();
    }
}
