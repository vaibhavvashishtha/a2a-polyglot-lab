package vyom.panel;

import java.nio.file.Files;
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
 *  it reads two Agent Cards and sends A2A messages. Same flow and same output as js-panel/src/panel.ts.
 *  Pre-built for you: A2aKit.java (connect, send, userMessage) and Approve.java. */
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

        A2aKit.Agent plans = null, supervisor = null;
        try {
            plans = connect(PLANS_URL);
            supervisor = connect(SUPERVISOR_URL);
        } catch (IllegalStateException e) {
            System.out.println("✗ " + e.getMessage() + "\nPanel " + id + ": UNAVAILABLE (nothing was sent)");
            System.exit(1);
        }
        System.out.println("found " + plans.name() + " at " + PLANS_URL + "\nfound " + supervisor.name() + " at " + SUPERVISOR_URL);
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
        // TODO 3c: send {questionId, text, confidence} to the Supervisor. INPUT_REQUIRED: save .state/paused.json. COMPLETED: SHOWN.
        System.out.println("TODO: the panel stops here for now (npm run step -- track/java-3c for the finished panel)");
        System.exit(0);
    }
}
