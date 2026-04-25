import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { addRuleToVault, updateRuleInVault, deleteRuleFromVault, listVaultRules } from "@/app/actions/vaultTools";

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
    }
  ];

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const response = await anthropic.messages.create({
          model: "claude-sonnet-4-20250514",
          max_tokens: 4096,
          messages: messages.map((m: any) => ({
            role: m.role,
            content: m.content
          })),
          tools,
          stream: true,
        });

        for await (const event of response) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            controller.enqueue(new TextEncoder().encode(event.delta.text));
          }

          // Handle tool use
          if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
            const toolUse = event.content_block;
            let toolResult;

            try {
              switch (toolUse.name) {
                case "add_rule_to_vault":
                  toolResult = await addRuleToVault(toolUse.input as any);
                  break;
                case "update_rule_in_vault":
                  toolResult = await updateRuleInVault(toolUse.input as any);
                  break;
                case "delete_rule_from_vault":
                  toolResult = await deleteRuleFromVault(toolUse.input as any);
                  break;
                case "list_vault_rules":
                  toolResult = await listVaultRules(toolUse.input as any);
                  break;
              }

              if (toolResult) {
                // Send tool result back to user as text
                controller.enqueue(new TextEncoder().encode(`\n\n✓ ${toolResult.message || 'Done'}`));
              }
            } catch (err: any) {
              controller.enqueue(new TextEncoder().encode(`\n\n⚠ Error: ${err.message}`));
            }
          }
        }

        controller.close();
      } catch (error: any) {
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