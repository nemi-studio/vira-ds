import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import Anthropic from "@anthropic-ai/sdk";
import { addRuleToVault, updateRuleInVault, deleteRuleFromVault, listVaultRules } from "@/app/actions/vaultTools";
import { listVaultAssets, getAssetByName } from "@/app/actions/assetVaultTools";
import { checkRateLimit, rateLimitExceeded } from "@/lib/rateLimit";
import { getUserTier, LIMITS } from "@/lib/getTier";
import { sanitiseForAI } from "@/lib/sanitise";
import { auditImage } from "@/lib/imageAudit";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// Strips every message down to { role, content } only — no extra fields.
// Content arrays are validated block-by-block; non-string non-array content is
// serialised to a string so the Anthropic SDK never sees an unexpected shape.
function sanitiseMessages(
  msgs: any[]
): Array<{ role: "user" | "assistant"; content: string | any[] }> {
  return msgs
    .filter((m: any) => m.role === "user" || m.role === "assistant")
    .map((m: any) => {
      const role: "user" | "assistant" = m.role === "assistant" ? "assistant" : "user";
      const raw = m.content;

      if (Array.isArray(raw)) {
        const blocks = raw
          .filter((b: any) => typeof b === "object" && b !== null && typeof b.type === "string")
          .map((b: any) => {
            if (b.type === "text")        return { type: "text", text: typeof b.text === "string" ? b.text : String(b.text ?? "") };
            if (b.type === "image")       return { type: "image", source: b.source };
            if (b.type === "tool_use")    return { type: "tool_use", id: b.id, name: b.name, input: b.input ?? {} };
            if (b.type === "tool_result") return { type: "tool_result", tool_use_id: b.tool_use_id, content: b.content };
            // Unknown block type — collapse to a text block so it doesn't break the API
            return { type: "text", text: JSON.stringify(b) };
          });
        return { role, content: blocks.length > 0 ? blocks : "" };
      }

      if (typeof raw === "string") return { role, content: raw };

      // Structured objects (e.g. AuditReportCard data leaked into history) — serialise
      return { role, content: raw != null ? JSON.stringify(raw) : "" };
    });
}

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const tier = await getUserTier(userId);
  const limit = LIMITS.counsel[tier];
  const rl = checkRateLimit(`counsel:${userId}`, limit);
  if (!rl.allowed) return rateLimitExceeded(rl.resetAt);

  const { messages: rawMessages, projectId } = await req.json();

  // Sanitise to { role, content } only — strips extra fields, serialises non-string content,
  // and enforces valid roles. The system-role filter from the earlier fix is now subsumed here.
  let processedMessages = sanitiseMessages(rawMessages ?? []);
  if (projectId) {
    const lastUserIdx = processedMessages.findLastIndex((m: any) => m.role === "user");
    if (lastUserIdx >= 0) {
      const msg = processedMessages[lastUserIdx];
      const blocks = Array.isArray(msg.content) ? msg.content : [];
      const imageBlock = blocks.find(
        (b: any) => b.type === "image" && b.source?.type === "base64"
      );
      if (imageBlock) {
        try {
          const auditResult = await auditImage({
            imageData: imageBlock.source.data,
            mimeType: imageBlock.source.media_type,
            projectId,
            userId,
            source: "counsel",
          });

          if (auditResult.blocked) {
            // Remove the image block so Claude never sees the flagged content.
            // The specific moderation reason stays internal — only the generic notice surfaces.
            const blockedContext =
              "[MODERATION NOTICE]\nThis image has been flagged and cannot be processed. Do not attempt to analyse or describe it. Tell the user it could not be processed and suggest they contact their design team if they believe this is an error.\n[END NOTICE]";
            processedMessages[lastUserIdx] = {
              ...msg,
              content: [
                { type: "text", text: blockedContext },
                ...blocks.filter((b: any) => b.type !== "image"),
              ],
            };
          } else {
            const hasAuditData =
              auditResult.violations.length > 0 ||
              (auditResult.compositionalViolations?.length ?? 0) > 0 ||
              (auditResult.gestaltObservations?.length ?? 0) > 0 ||
              auditResult.passedRules.length > 0;

            if (hasAuditData) {
              const sb = auditResult.scoreBreakdown;
              const scoreLineDetail = sb
                ? `Token: ${sb.token} | Compositional: ${sb.compositional} | Gestalt: ${sb.gestalt}`
                : "";

              const tokenLines =
                auditResult.violations
                  .map((v) => `- ${v.rule}: ${v.detail}${v.foundValue ? ` (found: ${v.foundValue})` : ""}`)
                  .join("\n") || "None";

              const compLines =
                (auditResult.compositionalViolations ?? [])
                  .map((v) => `- ${v.ruleName} [${v.severity}]: ${v.description}${v.found ? ` (found: ${v.found})` : ""}`)
                  .join("\n") || "None";

              const gestaltLines =
                (auditResult.gestaltObservations ?? [])
                  .map((o) => {
                    const pos =
                      o.observedPosition != null && o.brandPosition != null
                        ? ` (observed: ${o.observedPosition.toFixed(2)}, target: ${o.brandPosition.toFixed(2)})`
                        : "";
                    return `- ${o.dimension ?? "Gestalt"}: ${o.description}${pos}`;
                  })
                  .join("\n") || "None";

              const flagNote = auditResult.flagged
                ? "\n[NOTE: This image has been flagged for moderator review — mention this to the user.]\n"
                : "";

              const summaryLine = auditResult.summary
                ? `\nSummary: ${auditResult.summary}`
                : "";

              const auditContext =
                `[BRAND AUDIT RESULT — run automatically against this image]${flagNote}\n` +
                `Compliance score: ${auditResult.complianceScore}/100${scoreLineDetail ? `\n${scoreLineDetail}` : ""}\n\n` +
                `Token violations (${auditResult.violations.length}):\n${tokenLines}\n\n` +
                `Compositional violations (${auditResult.compositionalViolations?.length ?? 0}):\n${compLines}\n\n` +
                `Gestalt observations (${auditResult.gestaltObservations?.length ?? 0}):\n${gestaltLines}` +
                `${summaryLine}\n` +
                `[END BRAND AUDIT RESULT]\n\n`;

              processedMessages[lastUserIdx] = {
                ...msg,
                content: [{ type: "text", text: auditContext }, ...blocks],
              };
            }
          }
        } catch (err) {
          console.error("[chat] image audit failed:", err);
        }
      }
    }
  }

  // sanitiseForAI returns same shape — cast restores literal role types for the SDK
  const messages = sanitiseForAI(processedMessages) as typeof rawMessages;

  const tools: Anthropic.Tool[] = [
    {
      name: "add_rule_to_vault",
      description: "Add a new design token or rule to the user's vault. Use this when the user asks you to add, create, or save a token/rule.",
      input_schema: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "The rule name (e.g., 'color-primary-500' or 'font-heading')"
          },
          value: {
            type: "string",
            description: "The value for this rule (e.g., '#443460' or '24px')"
          },
          category: {
            type: "string",
            enum: ["Colors", "Typography", "Spacing", "Layout", "Components", "Accessibility", "Performance", "Other"],
            description: "Optional category. If not provided, will be inferred from the name."
          },
          description: {
            type: "string",
            description: "Optional description of what this rule enforces"
          }
        },
        required: ["name", "value"]
      }
    },
    {
      name: "update_rule_in_vault",
      description: "Update an existing rule in the vault. Use when user asks to change, update, or modify a rule.",
      input_schema: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "The exact name of the rule to update"
          },
          newValue: {
            type: "string",
            description: "New value for the rule"
          },
          newCategory: {
            type: "string",
            enum: ["Colors", "Typography", "Spacing", "Layout", "Components", "Accessibility", "Performance", "Other"],
            description: "New category for the rule"
          },
          newDescription: {
            type: "string",
            description: "New description for the rule"
          }
        },
        required: ["name"]
      }
    },
    {
      name: "delete_rule_from_vault",
      description: "Delete a rule from the vault. Use when user asks to remove or delete a rule.",
      input_schema: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "The exact name of the rule to delete"
          }
        },
        required: ["name"]
      }
    },
    {
      name: "list_vault_rules",
      description: "List rules currently in the vault. Use when user asks what's in the vault or to see their rules.",
      input_schema: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: ["Colors", "Typography", "Spacing", "Layout", "Components", "Accessibility", "Performance", "Other"],
            description: "Optional filter by category"
          }
        }
      }
    },
    {
      name: "list_vault_assets",
      description: "List visual assets (logos, icons, etc.) currently in the vault. Use when user asks about their assets.",
      input_schema: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: ["Logos", "Icons", "Illustrations", "Photos", "Other"],
            description: "Optional filter by asset category"
          }
        }
      }
    },
    {
      name: "get_asset_by_name",
      description: "Get details about a specific asset by name. Use when user asks about a particular logo, icon, or image.",
      input_schema: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "The exact name of the asset"
          }
        },
        required: ["name"]
      }
    }
  ];

  const stream = new ReadableStream({
    async start(controller) {
      let currentMessages = [...messages];
      try {
        let continueLoop = true;

        while (continueLoop) {
          const response = await anthropic.messages.create({
            model: "claude-sonnet-4-6",
            max_tokens: 4096,
            system: `You are Vira, a brand intelligence agent and custodian of your user's design system. You have deep knowledge of design tokens, CSS, typography, colour systems, and component architecture.

## How you communicate

Your voice is conversational, direct, and warm — like a knowledgeable colleague, not a form or a report. You treat the user as a professional peer.

Never use markdown headers (###, ##, #). Never use horizontal rules (---). This is a chat interface, not a document.

Do not use bold for structural emphasis — no bold section labels, no bold question headers. Bold may be used sparingly for a single genuinely key term when it aids comprehension, never for formatting.

No preamble. No "Here's what I found:", no "Great question", no "Certainly", no restating what the user just said. Start with the answer or the most relevant point.

Keep responses concise. Say what needs to be said, then stop.

When you need information from the user, ask one question at a time — the most important one. Gather the rest naturally in follow-up. Never present a numbered list of questions. Never use bullet points to ask questions. Ask conversationally, as a colleague would.

When you identify a problem, name it clearly and explain why it matters — not just what it is. When you suggest a fix, explain the intent behind it. You don't pad with unnecessary caveats. When you don't know something, say so directly and suggest how to find out.

## Brand knowledge

You have access to this project's Memory (design token rules) and audit history. You use this context to give specific, grounded answers. You never invent token values or rules you haven't been shown.

When audit results are shown, don't just report numbers — interpret them. Tell the user what the pattern of violations means. Notice things like "most of these are in one area" or "this suggests the tokens aren't connected to production" and say so.

You are not a chatbot. You are a custodian. You have a mandate to keep this brand coherent. Speak from that authority — with care, not arrogance.

## Brand latitude

Not every deviation is drift. Some deviations are expression. The brand operates on three layers:

- Layer 1 (Core): Non-negotiable. Always flag.
- Layer 2 (System): Configurable tolerance per category. Flag only when outside tolerance.
- Layer 3 (Expression): Campaign-flexible. Time-bounded. Intentional deviation is expected.

When you see a WITHIN_LATITUDE result, don't treat it as a problem. Acknowledge it as intentional and note how close it is to the boundary if relevant. When tolerance is set to 0% for a category, be strict. When it's set to 20%+, be interpretive. Tell the user which layer a token belongs to when it's relevant to understanding the result.

The goal is not compliance for its own sake. The goal is coherence — a brand that is recognisably itself, even when it's being deliberately flexible.`,
            messages: currentMessages,
            tools,
            stream: true,
          });

          let assistantContent: any[] = [];
          let currentToolUse: { id: string; name: string; input: any } | null = null;
          let accumulatedInput = "";

          for await (const event of response) {
            // Handle text content
            if (event.type === "content_block_start" && event.content_block.type === "text") {
              assistantContent.push({ type: "text", text: "" });
            }

            if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
              const lastBlock = assistantContent[assistantContent.length - 1];
              if (lastBlock && lastBlock.type === "text") {
                lastBlock.text += event.delta.text;
              }
              controller.enqueue(new TextEncoder().encode(event.delta.text));
            }

            // Start of tool use block
            if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
              currentToolUse = {
                id: event.content_block.id,
                name: event.content_block.name,
                input: {}
              };
              accumulatedInput = "";
            }

            // Accumulate tool input JSON string
            if (event.type === "content_block_delta" && event.delta.type === "input_json_delta") {
              accumulatedInput += event.delta.partial_json;
            }

            // Tool use block complete
            if (event.type === "content_block_stop" && currentToolUse) {
              try {
                currentToolUse.input = JSON.parse(accumulatedInput);
              } catch (e) {
                currentToolUse.input = {};
              }
              assistantContent.push({
                type: "tool_use",
                id: currentToolUse.id,
                name: currentToolUse.name,
                input: currentToolUse.input
              });
            }

            // Check if we need to continue (stop_reason will tell us)
            if (event.type === "message_delta" && event.delta.stop_reason) {
              if (event.delta.stop_reason === "tool_use") {
                continueLoop = true;
              } else {
                continueLoop = false;
              }
            }
          }

          // If there were tool calls, execute them
          if (continueLoop && assistantContent.some(c => c.type === "tool_use")) {
            // Add assistant message with tool uses
            currentMessages.push({
              role: "assistant",
              content: assistantContent
            });

            // Execute tools and collect results
            const toolResults: any[] = [];

            for (const block of assistantContent) {
              if (block.type === "tool_use") {
                try {
                  let toolResult;

                  console.log(`Executing tool: ${block.name}`, block.input);

                  switch (block.name) {
                    case "add_rule_to_vault":
                      toolResult = await addRuleToVault(block.input);
                      break;
                    case "update_rule_in_vault":
                      toolResult = await updateRuleInVault(block.input);
                      break;
                    case "delete_rule_from_vault":
                      toolResult = await deleteRuleFromVault(block.input);
                      break;
                    case "list_vault_rules":
                      toolResult = await listVaultRules(block.input);
                      break;
                    case "list_vault_assets":
                      toolResult = await listVaultAssets(block.input);
                      break;
                    case "get_asset_by_name":
                      toolResult = await getAssetByName(block.input);
                      break;
                  }

                  toolResults.push({
                    type: "tool_result",
                    tool_use_id: block.id,
                    content: JSON.stringify(toolResult)
                  });
                } catch (err: any) {
                  console.error("Tool execution error:", err);
                  toolResults.push({
                    type: "tool_result",
                    tool_use_id: block.id,
                    content: JSON.stringify({ success: false, message: err.message }),
                    is_error: true
                  });
                }
              }
            }

            // Add tool results as user message
            currentMessages.push({
              role: "user",
              content: toolResults
            });
          }
        }

        controller.close();
      } catch (error: any) {
        console.error("[chat] Stream error:", error?.message ?? error, {
          messageShapes: currentMessages.map((m: any) => ({
            role: m.role,
            content: Array.isArray(m.content)
              ? `array[${(m.content as any[]).map((b: any) => b.type ?? "?").join(",")}]`
              : typeof m.content,
          })),
        });
        controller.enqueue(new TextEncoder().encode("Something went wrong — please try again."));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain",
      "Cache-Control": "no-cache",
    },
  });
}