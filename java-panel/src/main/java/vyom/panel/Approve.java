package vyom.panel;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Map;

import com.google.gson.Gson;

/** npm run approve:java -- Kiran: a supervisor approves the paused answer (same taskId, same contextId).
 *  npm run approve:java -- Kiran --reject: the supervisor rejects it instead, and nothing is shown. */
public class Approve {

    @SuppressWarnings("unchecked")
    public static void main(String[] args) throws Exception {
        String by = args.length > 0 && !args[0].equals("--reject") ? args[0] : "Kiran";
        boolean approve = !Arrays.asList(args).contains("--reject");
        Path state = A2aKit.ROOT.resolve(".state/paused.json");
        Map<String, String> paused = new Gson().fromJson(Files.readString(state), Map.class);
        A2aKit.Agent supervisor = A2aKit.connect(A2aKit.SUPERVISOR_URL);
        A2aKit.Outcome s = A2aKit.send(supervisor, "Supervisor", A2aKit.userMessage(Map.of("approve", approve, "by", by), paused.get("taskId"), paused.get("contextId")));
        System.out.println(s.taskId.equals(paused.get("taskId")) ? "  same task as before, resumed" : "  (a new task: the old one was not found)");
        Files.delete(state);
        if (s.state.equals("COMPLETED")) {
            System.out.println("Panel " + paused.get("id") + ": SHOWN (approved by " + by + ") · " + paused.get("text") + " [" + paused.get("cites") + "]");
        } else {
            System.out.println("Panel " + paused.get("id") + ": NOTHING SHOWN (supervisor " + s.state + ")");
        }
        System.exit(0);
    }
}
