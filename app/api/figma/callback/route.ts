import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import FigmaConnection from "@/models/FigmaConnection";
import { encrypt } from "@/lib/crypto";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const origin = req.nextUrl.origin;

  if (!code || !state) {
    return NextResponse.redirect(`${origin}/account?error=figma_auth_failed`);
  }

  const { userId } = await auth();

  if (!userId || userId !== state) {
    return NextResponse.redirect(`${origin}/account?error=unauthorized`);
  }

  try {
    // Exchange code for access token - FIXED ENDPOINT
    const tokenResponse = await fetch("https://api.figma.com/v1/oauth/token", {
      method: "POST",
      headers: { 
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: process.env.FIGMA_CLIENT_ID!,
        client_secret: process.env.FIGMA_CLIENT_SECRET!,
        redirect_uri: process.env.FIGMA_REDIRECT_URI!,
        code: code,
        grant_type: "authorization_code",
      }).toString(),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error("Figma token exchange failed:", errorText);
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
        accessToken: encrypt(tokenData.access_token),
        refreshToken: tokenData.refresh_token ? encrypt(tokenData.refresh_token) : null,
        expiresAt: tokenData.expires_in ? new Date(Date.now() + tokenData.expires_in * 1000) : null,
        figmaUserId: userData.id,
        figmaEmail: userData.email,
      },
      { upsert: true, new: true }
    );

    return NextResponse.redirect(`${origin}/account?figma=connected`);
  } catch (error: any) {
    console.error("Figma OAuth error:", error);
    return NextResponse.redirect(`${origin}/account?error=figma_connection_failed`);
  }
}