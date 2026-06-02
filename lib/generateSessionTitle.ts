import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

/**
 * Generates a 4-6 word session title from the user's first message.
 * Called fire-and-forget from the chat POST handler — never blocks streaming.
 */
export async function generateSessionTitle(firstUserMessage: string): Promise<string> {
  try {
    const response = await client.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 30,
      messages: [{
        role: "user",
        content: `Generate a 4-6 word title summarising this design system question. Return ONLY the title, no quotes, no punctuation at the end.

Question: ${firstUserMessage.slice(0, 500)}`,
      }],
    });

    const content = response.content[0];
    if (content.type !== "text") return "New chat";

    return content.text.trim().slice(0, 60);
  } catch (err) {
    console.error("[generateSessionTitle] Failed:", err);
    return "New chat";
  }
}
