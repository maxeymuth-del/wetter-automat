import type { ClaudeClient } from "../generate";

export interface FakeReply {
  text: string;
  stop_reason?: string;
  model?: string;
  iterations?: { type: string }[];
}

/** Ersetzt `client.beta.messages.stream` – keine echten API-Aufrufe in Tests. */
export function fakeClient(replies: (FakeReply | Error)[]) {
  const calls: Record<string, unknown>[] = [];
  let i = 0;
  const client = {
    beta: {
      messages: {
        stream(params: Record<string, unknown>) {
          calls.push(params);
          const reply = replies[Math.min(i++, replies.length - 1)];
          if (reply instanceof Error) throw reply;
          const chunks = reply.text.match(/[\s\S]{1,40}/g) ?? [];
          return {
            async *[Symbol.asyncIterator]() {
              for (const c of chunks) {
                yield { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: c } };
              }
            },
            async finalMessage() {
              return {
                model: reply.model ?? "claude-sonnet-5-5",
                stop_reason: reply.stop_reason ?? "end_turn",
                content: [{ type: "text", text: reply.text }],
                usage: { iterations: reply.iterations ?? [] },
              };
            },
          };
        },
      },
    },
  } as unknown as ClaudeClient;
  return { client, calls };
}
