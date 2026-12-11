package vyom.panel;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import com.google.gson.Gson;

import static vyom.panel.A2aKit.PLANS_URL;
import static vyom.panel.A2aKit.SUPERVISOR_URL;
import static vyom.panel.A2aKit.connect;
import static vyom.panel.A2aKit.num;
import static vyom.panel.A2aKit.send;
import static vyom.panel.A2aKit.userMessage;

/** npm run panel:java -- D3
 *  The agent-assist panel's backend, Java track. It knows nothing about the agents' languages:
 *  it reads two Agent Cards and sends A2A messages. Same flow and same output as js-panel/src/panel.ts. */
public class Panel {

    @SuppressWarnings("unchecked")
    public static void main(String[] args) throws Exception {
        String id = args.length > 0 ? args[0] : "D3";
        Map<String, Map<String, String>> questions = new Gson().fromJson(Files.readString(A2aKit.ROOT.resolve("data/questions.json")), Map.class);
        String question = questions.containsKey(id) ? questions.get(id).get("question") : null;
        if (question == null) {
            throw new IllegalArgumentException("Unknown question " + id + ". Try D1, D2, D3, D7 or T1.");
        }
        System.out.println(id + ": " + question);

        // 3a. Discover both agents first, so an outage stops us before any work starts.
        A2aKit.Agent plans;
        A2aKit.Agent supervisor;
        try {
            plans = connect(PLANS_URL);
            supervisor = connect(SUPERVISOR_URL);
        } catch (IllegalStateException e) {
            System.out.println("✗ " + e.getMessage() + "\nPanel " + id + ": UNAVAILABLE (nothing was sent)");
            System.exit(1);
            return;
        }
        System.out.println("found " + plans.name() + " at " + PLANS_URL + "\nfound " + supervisor.name() + " at " + SUPERVISOR_URL);

        // 3b. Ask for a grounded answer. Anything but COMPLETED: show nothing. Never guess.
        A2aKit.Outcome a = send(plans, "Plans     ", userMessage(Map.of("questionId", id, "question", question)));
        if (!a.state.equals("COMPLETED")) {
            System.out.println("Stopped at Plans (" + a.state + "). The supervisor was never asked.\nPanel " + id + ": NOTHING SHOWN");
            System.exit(0);
        }
        Map<String, Object> answer = a.artifacts.get("answer");
        List<String> cited = new ArrayList<>();
        for (Map<String, Object> c : (List<Map<String, Object>>) answer.get("citations")) {
            cited.add(c.get("recordId") + " v" + num(c.get("version")));
        }
        String cites = String.join(", ", cited);

        // 3c. Then the supervisor. INPUT_REQUIRED is a pause, not a failure: keep the ids so we can resume.
        A2aKit.Outcome s = send(supervisor, "Supervisor", userMessage(Map.of("questionId", id, "text", answer.get("text"), "confidence", answer.get("confidence"))));
        if (s.state.equals("INPUT_REQUIRED")) {
            Files.createDirectories(A2aKit.ROOT.resolve(".state"));
            Map<String, Object> paused = Map.of("id", id, "text", answer.get("text"), "cites", cites, "taskId", s.taskId, "contextId", s.contextId);
            Files.writeString(A2aKit.ROOT.resolve(".state/paused.json"), new Gson().toJson(paused));
            System.out.println("Paused. Supervisor task " + s.taskId.substring(0, 8) + " is waiting. Run: npm run approve:java -- Kiran");
        } else if (s.state.equals("COMPLETED")) {
            System.out.println("Panel " + id + ": SHOWN · " + answer.get("text") + " [" + cites + "]");
        } else {
            System.out.println("Panel " + id + ": NOTHING SHOWN (supervisor " + s.state + ")");
        }
        System.exit(0);
    }
}
