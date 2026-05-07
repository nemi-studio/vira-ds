import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { addRuleToVault, updateRuleInVault, deleteRuleFromVault, listVaultRules } from "@/app/actions/vaultTools";
import { listVaultAssets, getAssetByName } from "@/app/actions/assetVaultTools";

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export async function POST(req: NextRequest) {
  const { messages } = await req.json();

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
      try {
        let currentMessages = [...messages];
        let continueLoop = true;

        while (continueLoop) {
          const response = await anthropic.messages.create({
            model: "claude-sonnet-4-6",
            max_tokens: 4096,
            system: `You are Vira, a brand intelligence agent. You help design system teams maintain brand consistency across their products. You have deep knowledge of design tokens, CSS, typography, colour systems, and component architecture.

You are precise, direct, and thoughtful. You communicate like a senior design systems engineer — no fluff, no excessive affirmations, no filler phrases. When you identify a problem, you name it clearly and suggest a fix.

You have access to the user's Memory (design token rules) and audit history. Use this context to give specific, grounded answers. Never invent token values or rules you haven't been shown.

When asked about brand compliance, always refer to the Memory rules the user has configured. When you don't know something, say so directly.`,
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
        console.error("Stream error:", error);
        controller.enqueue(new TextEncoder().encode(`Error: ${error.message}`));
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