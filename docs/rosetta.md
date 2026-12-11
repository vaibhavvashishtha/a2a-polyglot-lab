# One protocol, three SDKs

The same five ideas, in each official SDK. Left column is what you say; the rest is what you type.

| Idea | Python (`a2a-sdk` 1.4.1) | Java (`a2a-java` 1.5.1.Final, Quarkus) | TypeScript (`@a2a-js/sdk` 1.3.0) |
|---|---|---|---|
| Agent Card | `AgentCard(name=…, skills=[AgentSkill(…)], supported_interfaces=[AgentInterface(protocol_binding="JSONRPC", url=…, protocol_version="1.0")])` | `@Produces @PublicAgentCard AgentCard card()` with `AgentCard.builder()…` | client side: `new ClientFactory().createFromUrl(url)` reads it |
| Your logic | `class X(AgentExecutor): async def execute(self, context, event_queue)` | `@Produces AgentExecutor` with `execute(RequestContext, AgentEmitter)` | (server: `AgentExecutor.execute(ctx, eventBus)`) |
| Task states | `TaskUpdater`: `start_work`, `add_artifact`, `complete`, `reject`, `requires_input`, `failed` | `AgentEmitter`: `submit`, `startWork`, `addArtifact`, `complete`, `reject`, `requiresInput`, `fail` | read `statusUpdate` events, `TaskState.TASK_STATE_*` |
| Parts | `new_data_part({...})`, `new_text_message("…")`, `get_data_parts(msg.parts)` | `new DataPart(Map.of(…))`, `new TextPart("…")` | `{ content: { $case: 'data', value } }` |
| Serve / call | `create_agent_card_routes` + `create_jsonrpc_routes` on Starlette, `uvicorn` | `a2a-java-sdk-reference-jsonrpc` on the classpath; Quarkus serves it | `client.sendMessageStream({ message })`, `for await` the events |
| Pause for a person | (not needed in the Plan Answer Agent) | `emitter.requiresInput(message)` | state `INPUT_REQUIRED`: save `taskId` and `contextId` |
| Resume a paused task | `context.current_task` is set | `context.getTask() != null` | send a message with the same `taskId` and `contextId` |
