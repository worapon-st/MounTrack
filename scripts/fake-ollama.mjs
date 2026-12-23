// A stand-in for Ollama on this computer, so the real app can be tested without a model.
import { createServer } from "node:http";

/**
 * `say` gets the messages so far, and answers with `{ text }`, with `{ use, input }` for a tool,
 * or with null to begin and never go on.
 */
export async function fakeOllama(say) {
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    if (request.url === "/v1/models") {
      response.setHeader("Content-Type", "application/json");
      return response.end(JSON.stringify({ data: [{ id: "fake:1b" }] }));
    }
    const answer = say(JSON.parse(body).messages);
    const event = (delta, finish_reason = null) => response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
    response.setHeader("Content-Type", "text/event-stream");
    if (!answer) return event({ role: "assistant", content: "Let me see" });
    if (answer.text) event({ role: "assistant", content: answer.text });
    if (answer.use) event({ tool_calls: [{ index: 0, id: "call", type: "function", function: { name: answer.use, arguments: JSON.stringify(answer.input) } }] });
    event({}, answer.use ? "tool_calls" : "stop");
    response.end("data: [DONE]\n\n");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}/v1`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
