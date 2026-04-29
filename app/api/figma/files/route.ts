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

    // Get user's files from Figma API
    const userResponse = await fetch("https://api.figma.com/v1/me", {
      headers: { "Authorization": `Bearer ${connection.accessToken}` },
    });

    if (!userResponse.ok) {
      throw new Error("Failed to fetch user data from Figma");
    }

    const userData = await userResponse.json();

    // Fetch files from each team
    const allFiles: any[] = [];
    
    if (userData.teams && userData.teams.length > 0) {
      for (const team of userData.teams) {
        try {
          const teamFilesResponse = await fetch(
            `https://api.figma.com/v1/teams/${team.id}/projects`,
            {
              headers: { "Authorization": `Bearer ${connection.accessToken}` },
            }
          );

          if (teamFilesResponse.ok) {
            const teamProjects = await teamFilesResponse.json();
            
            // Get files from each project
            for (const project of teamProjects.projects || []) {
              const projectFilesResponse = await fetch(
                `https://api.figma.com/v1/projects/${project.id}/files`,
                {
                  headers: { "Authorization": `Bearer ${connection.accessToken}` },
                }
              );

              if (projectFilesResponse.ok) {
                const projectFiles = await projectFilesResponse.json();
                allFiles.push(...(projectFiles.files || []));
              }
            }
          }
        } catch (err) {
          console.error(`Failed to fetch files for team ${team.id}:`, err);
        }
      }
    }

    return NextResponse.json({
      files: allFiles,
      email: userData.email,
    });

  } catch (error: any) {
    console.error("Failed to fetch Figma files:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}