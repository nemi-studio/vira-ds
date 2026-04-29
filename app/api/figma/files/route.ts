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

    // Get user's teams
    const teamsResponse = await fetch("https://api.figma.com/v1/me", {
      headers: { "Authorization": `Bearer ${connection.accessToken}` },
    });

    const userData = await teamsResponse.json();
    
    // Get projects for each team
    const allFiles: any[] = [];
    
    // Figma's /me endpoint doesn't return files directly
    // We need to get team projects first, then files within projects
    // For now, let's return a structure that shows teams
    
    return NextResponse.json({
      teams: userData.teams || [],
      email: userData.email,
    });

  } catch (error: any) {
    console.error("Failed to fetch Figma files:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}