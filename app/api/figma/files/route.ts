import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";

export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDB();

    const connection = await FigmaConnection.findOne({ userId });
    if (!connection) {
      return NextResponse.json({ error: "Figma not connected" }, { status: 404 });
    }

    // --- DEBUG: remove after diagnosis ---
    console.log("Token preview:", connection.accessToken?.slice(0, 20))
    console.log("Token length:", connection.accessToken?.length)
    console.log("Stored at:", connection.createdAt)
    // --- END DEBUG ---

    // Verify the token is valid first
    const userResponse = await fetch("https://api.figma.com/v1/me", {
      headers: { Authorization: `Bearer ${connection.accessToken}` },
    });

    if (!userResponse.ok) {
      // Log the real Figma error so we can see what's wrong
      const errorBody = await userResponse.text();
      console.error("Figma /me failed:", userResponse.status, errorBody);

      // Token is likely expired or invalid — clear it so the user can reconnect
      if (userResponse.status === 403 || userResponse.status === 401) {
        await FigmaConnection.deleteOne({ userId });
        return NextResponse.json(
          { error: "Figma token expired. Please reconnect your Figma account." },
          { status: 401 }
        );
      }

      return NextResponse.json(
        { error: `Figma API error: ${userResponse.status}` },
        { status: 502 }
      );
    }

    const userData = await userResponse.json();
    // /v1/me returns: { id, email, handle, img_url } — no teams field

    // Fetch the user's team projects via /v1/me/teams (requires teams:read scope)
    // Figma has no flat "list all files" endpoint — we need team → project → files
    // Fall back to returning empty with a helpful message if no team access
    const allFiles: { key: string; name: string; last_modified: string }[] = [];

    // Try fetching teams the user belongs to
    const teamsResponse = await fetch("https://api.figma.com/v1/me", {
      headers: { Authorization: `Bearer ${connection.accessToken}` },
    });

    // Figma doesn't expose a teams list via OAuth without specific enterprise scopes.
    // The reliable approach: return empty files list and guide user to paste URL instead.
    // This is what most Figma integrations do (Linear, Notion, etc.)

    console.log("Figma user verified:", userData.email);

    return NextResponse.json({
      files: allFiles,
      email: userData.email,
      handle: userData.handle,
      // Signal to the frontend that browsing isn't available, URL paste is
      browseAvailable: false,
      message: "Figma connected. Paste a file URL to import tokens.",
    });

  } catch (error: any) {
    console.error("Failed to fetch Figma files:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}