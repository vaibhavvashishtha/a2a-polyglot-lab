package vyom.panel;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.BiConsumer;

import com.google.gson.Gson;

import org.a2aproject.sdk.A2A;
import org.a2aproject.sdk.client.Client;
import org.a2aproject.sdk.client.ClientEvent;
import org.a2aproject.sdk.client.MessageEvent;
import org.a2aproject.sdk.client.TaskEvent;
import org.a2aproject.sdk.client.TaskUpdateEvent;
import org.a2aproject.sdk.client.config.ClientConfig;
import org.a2aproject.sdk.client.transport.jsonrpc.JSONRPCTransport;
import org.a2aproject.sdk.client.transport.jsonrpc.JSONRPCTransportConfig;
import org.a2aproject.sdk.spec.AgentCard;
import org.a2aproject.sdk.spec.DataPart;
import org.a2aproject.sdk.spec.Message;
import org.a2aproject.sdk.spec.Part;
import org.a2aproject.sdk.spec.TaskArtifactUpdateEvent;
import org.a2aproject.sdk.spec.TaskState;
import org.a2aproject.sdk.spec.TaskStatus;
import org.a2aproject.sdk.spec.TaskStatusUpdateEvent;
import org.a2aproject.sdk.spec.TextPart;

/** Small helpers around the official A2A Java SDK client, so the live-coded panel stays short (Java track).
 *  The same jobs as js-panel/src/a2a.ts: read a card, send one streaming message, print each event, tell the control room. */
public final class A2aKit {

    public static final String PLANS_URL = env("PLANS_URL", "http://localhost:4201");
    public static final String SUPERVISOR_URL = env("SUPERVISOR_URL", "http://localhost:4200");
    private static final String UI_URL = env("UI_URL", "http://localhost:4300");
    /** The repo root: npm scripts run from it, Maven runs from java-panel/. */
    public static final Path ROOT = Files.exists(Path.of("data")) ? Path.of(".") : Path.of("..");
    private static final Gson GSON = new Gson();
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(300)).build();

    static {   // print ₹ and · correctly whatever the terminal's default charset
        System.setOut(new java.io.PrintStream(new java.io.FileOutputStream(java.io.FileDescriptor.out), true, java.nio.charset.StandardCharsets.UTF_8));
    }

    private A2aKit() {
    }

    private static String env(String name, String fallback) {
        String v = System.getenv(name);
        return v == null || v.isBlank() ? fallback : v;
    }

    /** An agent we found by its card, and a client to talk to it. */
    public record Agent(Client client, String name, String url) {
    }

    /** What came back: the last state, the ids (to resume a paused task), the artifacts by name, the last line said. */
    public static final class Outcome {
        public String state = "UNKNOWN";
        public String taskId = "";
        public String contextId = "";
        public String text = "";
        public final Map<String, Map<String, Object>> artifacts = new LinkedHashMap<>();
    }

    /** Tells the control room (npm run ui, port 4300) what just happened. Silent and instant when it isn't running. */
    static void emit(Map<String, Object> event) {
        Map<String, Object> body = new LinkedHashMap<>(event);
        body.put("source", "panel");
        body.put("run", "Panel.java · pid " + ProcessHandle.current().pid());
        body.put("at", System.currentTimeMillis());
        try {
            HTTP.send(HttpRequest.newBuilder(URI.create(UI_URL + "/api/events")).timeout(Duration.ofMillis(300))
                    .header("content-type", "application/json").POST(HttpRequest.BodyPublishers.ofString(GSON.toJson(body))).build(),
                    HttpResponse.BodyHandlers.discarding());
        } catch (Exception e) {
            // no control room running: nothing to do
        }
    }

    /** Reads the Agent Card at url/.well-known/agent-card.json and returns a client for it. */
    public static Agent connect(String url) {
        try {
            AgentCard card = A2A.getAgentCard(url);
            Client client = Client.builder(card)
                    .clientConfig(new ClientConfig.Builder().setStreaming(true).build())
                    .withTransport(JSONRPCTransport.class, new JSONRPCTransportConfig())
                    .build();
            emit(Map.of("type", "card", "agent", card.name(), "url", url));
            return new Agent(client, card.name(), url);
        } catch (Exception e) {
            emit(Map.of("type", "unreachable", "url", url, "error", String.valueOf(e.getMessage())));
            throw new IllegalStateException(url + " is not answering (" + e.getClass().getSimpleName() + "). Is terminal 1 running?");
        }
    }

    /** A user message carrying one JSON data part; pass taskId and contextId to continue a paused task. */
    public static Message userMessage(Map<String, Object> data, String taskId, String contextId) {
        Message.Builder b = Message.builder().role(Message.Role.ROLE_USER).messageId(UUID.randomUUID().toString())
                .parts(List.<Part<?>>of(new DataPart(data)));
        if (taskId != null && !taskId.isEmpty()) {
            b.taskId(taskId).contextId(contextId);
        }
        return b.build();
    }

    public static Message userMessage(Map<String, Object> data) {
        return userMessage(data, null, null);
    }

    /** Prints JSON numbers the way JavaScript does: 4.0 as 4. */
    public static String num(Object v) {
        return v instanceof Double d && d == Math.rint(d) ? String.valueOf(d.longValue()) : String.valueOf(v);
    }

    private static String shortState(TaskState s) {
        return s.name().replace("TASK_STATE_", "");
    }

    private static String text(Message m) {
        if (m == null) {
            return "";
        }
        List<String> out = new ArrayList<>();
        for (Part<?> p : m.parts()) {
            if (p instanceof TextPart t) {
                out.add(t.text());
            }
        }
        return String.join(" ", out);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(List<Part<?>> parts) {
        for (Part<?> p : parts) {
            if (p instanceof DataPart d && d.data() instanceof Map<?, ?> m) {
                return (Map<String, Object>) m;
            }
        }
        return Map.of();
    }

    private static String json(Object o) {
        return GSON.toJson(o).replace(".0,", ",").replace(".0}", "}");
    }

    /** Sends one message with SendStreamingMessage and prints each event as it arrives. */
    public static Outcome send(Agent agent, String label, Message message) {
        Outcome out = new Outcome();
        long t0 = System.currentTimeMillis();
        CompletableFuture<Outcome> done = new CompletableFuture<>();
        emit(Map.of("type", "send", "agent", agent.name(), "data", data(message.parts())));
        BiConsumer<ClientEvent, AgentCard> onEvent = (event, card) -> {
            String at = String.format("+%.1fs", (System.currentTimeMillis() - t0) / 1000.0);
            if (event instanceof TaskEvent te) {
                out.taskId = te.getTask().id();
                out.contextId = te.getTask().contextId();
                out.state = shortState(te.getTask().status().state());
                System.out.printf("  %s  %s  task %s  %s%n", label, at, out.taskId.substring(0, 8), out.state);
                if (te.getTask().status().state().isFinal() && message.taskId() == null) {
                    done.complete(out);
                }
            } else if (event instanceof TaskUpdateEvent ue && ue.getUpdateEvent() instanceof TaskStatusUpdateEvent su) {
                TaskStatus status = su.status();
                if (out.taskId.isEmpty()) {
                    out.taskId = su.taskId();
                    out.contextId = su.contextId();
                }
                out.state = shortState(status.state());
                out.text = text(status.message());
                System.out.printf("  %s  %s  %-14s %s%n", label, at, out.state, out.text);
                emit(Map.of("type", "status", "agent", agent.name(), "taskId", out.taskId, "contextId", out.contextId, "state", out.state, "text", out.text));
                if (status.state().isFinal() || status.state().isInterrupted()) {
                    done.complete(out);
                }
            } else if (event instanceof TaskUpdateEvent ue && ue.getUpdateEvent() instanceof TaskArtifactUpdateEvent au) {
                Map<String, Object> value = data(au.artifact().parts());
                out.artifacts.put(au.artifact().name(), value);
                System.out.printf("  %s  %s  artifact %s %s%n", label, at, au.artifact().name(), json(value));
                emit(Map.of("type", "artifact", "agent", agent.name(), "taskId", au.taskId(), "name", au.artifact().name(), "data", value));
            } else if (event instanceof MessageEvent me) {
                out.state = "MESSAGE";
                out.text = text(me.getMessage());
                System.out.printf("  %s  %s  message: %s%n", label, at, out.text);
                done.complete(out);
            }
        };
        try {
            agent.client().sendMessage(message, List.of(onEvent), done::completeExceptionally, null);
            return done.get(30, TimeUnit.SECONDS);
        } catch (Exception e) {
            out.state = "ERROR";
            out.text = String.valueOf(e.getMessage());
            System.out.printf("  %s  ERROR %s%n", label, out.text);
            return out;
        }
    }
}
