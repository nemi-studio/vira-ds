import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  if (!code || !state) {
    return NextResponse.redirect("/account?error=figma_auth_failed");
  }

  const { userId } = await auth();

  if (!userId || userId !== state) {
    return NextResponse.redirect("/account?error=unauthorized");
  }

  try {
    // Exchange code for access token
    const tokenResponse = await fetch("https://www.figma.com/api/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: process.env.FIGMA_CLIENT_ID,
        client_secret: process.env.FIGMA_CLIENT_SECRET,
        redirect_uri: process.env.FIGMA_REDIRECT_URI,
        code,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenResponse.ok) {
      throw new Error("Failed to exchange code for token");
    }

    const tokenData = await tokenResponse.json();

    // Get Figma user info
    const userResponse = await fetch("https://api.figma.com/v1/me", {
      headers: { "Authorization": `Bearer ${tokenData.access_token}` },
    });

    const userData = await userResponse.json();

    // Save connection to database
    await connectToDB();

    await FigmaConnection.findOneAndUpdate(
      { userId },
      {
        userId,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: tokenData.expires_in ? new Date(Date.now() + tokenData.expires_in * 1000) : null,
        figmaUserId: userData.id,
        figmaEmail: userData.email,
      },
      { upsert: true, new: true }
    );

    return NextResponse.redirect("/account?figma=connected");
  } catch (error: any) {
    console.error("Figma OAuth error:", error);
    return NextResponse.redirect("/account?error=figma_connection_failed");
  }
}