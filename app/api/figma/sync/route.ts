import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";
import Rule from "@/models/Rule";

// Helper to extract design tokens from Figma file
async function extractTokensFromFile(fileKey: string, accessToken: string) {
  // Get file metadata
  const fileResponse = await fetch(`https://api.figma.com/v1/files/${fileKey}`, {
    headers: { "Authorization": `Bearer ${accessToken}` },
  });

  if (!fileResponse.ok) {
    throw new Error("Failed to fetch Figma file");
  }

  const fileData = await fileResponse.json();

  // Get local variables (design tokens) from the file
  const variablesResponse = await fetch(`https://api.figma.com/v1/files/${fileKey}/variables/local`, {
    headers: { "Authorization": `Bearer ${accessToken}` },
  });

  const tokens: any[] = [];

  if (variablesResponse.ok) {
    const variablesData = await variablesResponse.json();
    
    // Parse Figma variables into Vira rules
    Object.values(variablesData.meta?.variables || {}).forEach((variable: any) => {
      const category = inferCategory(variable.name, variable.resolvedType);
      const value = extractVariableValue(variable, variablesData.meta?.variableCollections);

      if (value) {
        tokens.push({
          name: variable.name,
          value: value,
          category: category,
          description: `Synced from Figma: ${fileData.name}`,
          source: "figma",
        });
      }
    });
  }

  // Also extract styles (colors, text styles, effects)
  if (fileData.styles) {
    Object.entries(fileData.styles).forEach(([styleId, style]: [string, any]) => {
      const category = inferStyleCategory(style.styleType);
      
      tokens.push({
        name: style.name,
        value: formatStyleValue(style),
        category: category,
        description: `Synced from Figma: ${fileData.name}`,
        source: "figma",
      });
    });
  }

  return {
    tokens,
    fileName: fileData.name,
    fileKey,
  };
}

// Infer category from variable name/type
function inferCategory(name: string, type: string): string {
  const nameLower = name.toLowerCase();
  
  if (nameLower.includes("color") || nameLower.includes("bg") || nameLower.includes("text") || type === "COLOR") {
    return "Colors";
  }
  if (nameLower.includes("font") || nameLower.includes("text") || nameLower.includes("type") || type === "FLOAT") {
    return "Typography";
  }
  if (nameLower.includes("space") || nameLower.includes("gap") || nameLower.includes("padding") || nameLower.includes("margin")) {
    return "Spacing";
  }
  if (nameLower.includes("radius") || nameLower.includes("border") || nameLower.includes("shadow")) {
    return "Layout";
  }
  
  return "Other";
}

// Infer category from style type
function inferStyleCategory(styleType: string): string {
  switch (styleType) {
    case "FILL":
      return "Colors";
    case "TEXT":
      return "Typography";
    case "EFFECT":
      return "Layout";
    default:
      return "Other";
  }
}

// Extract value from Figma variable
function extractVariableValue(variable: any, collections: any): string | null {
  const modeValues = variable.valuesByMode;
  if (!modeValues) return null;

  // Get the first mode's value
  const firstModeId = Object.keys(modeValues)[0];
  const value = modeValues[firstModeId];

  switch (variable.resolvedType) {
    case "COLOR":
      if (value.r !== undefined) {
        return rgbaToHex(value.r, value.g, value.b, value.a);
      }
      break;
    case "FLOAT":
      return `${value}px`;
    case "STRING":
      return value;
    default:
      return String(value);
  }

  return null;
}

// Format style value
function formatStyleValue(style: any): string {
  // This would need proper implementation based on style type
  // For now, return a placeholder
  return style.description || "See Figma";
}

// Convert RGBA to hex
function rgbaToHex(r: number, g: number, b: number, a: number = 1): string {
  const toHex = (n: number) => {
    const hex = Math.round(n * 255).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  };
  
  const hex = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  return a < 1 ? `${hex}${toHex(a)}` : hex;
}

// POST - Sync tokens from Figma file
export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { fileKey } = await req.json();

    if (!fileKey) {
      return NextResponse.json({ error: "File key required" }, { status: 400 });
    }

    await connectToDB();

    // Get Figma connection
    const connection = await FigmaConnection.findOne({ userId });
    if (!connection) {
      return NextResponse.json({ error: "Figma not connected" }, { status: 404 });
    }

    // Extract tokens from file
    const { tokens, fileName } = await extractTokensFromFile(fileKey, connection.accessToken);

    // Import tokens into vault
    let imported = 0;
    let updated = 0;

    for (const token of tokens) {
      const existing = await Rule.findOne({ userId, name: token.name });

      if (existing) {
        await Rule.updateOne(
          { userId, name: token.name },
          {
            value: token.value,
            category: token.category,
            description: token.description,
          }
        );
        updated++;
      } else {
        await Rule.create({
          userId,
          name: token.name,
          value: token.value,
          category: token.category,
          description: token.description,
        });
        imported++;
      }
    }

    // Update last synced time
    await FigmaConnection.updateOne(
      { userId },
      { 
        lastSyncedAt: new Date(),
        selectedFileKeys: [fileKey], // Store for future syncs
      }
    );

    return NextResponse.json({
      success: true,
      fileName,
      imported,
      updated,
      total: tokens.length,
    });

  } catch (error: any) {
    console.error("Sync error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}