import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectToDB } from "@/lib/mongoose";
import GitHubConnection from "@/models/GitHubConnection";
import { encrypt } from "@/lib/crypto";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const origin = req.nextUrl.origin;

  if (!code || !state) {
    return NextResponse.redirect(`${origin}/account?error=github_auth_failed`);
  }

  const { userId } = await auth();
  if (!userId || userId !== state) {
    return NextResponse.redirect(`${origin}/account?error=unauthorized`);
  }

  try {
    // Exchange code for access token
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: process.env.GITHUB_REDIRECT_URI,
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      throw new Error(tokenData.error_description ?? "No access token returned");
    }

    // Fetch GitHub user info
    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: "application/vnd.github+json",
      },
    });
    const userData = await userRes.json();

    await connectToDB();
    await GitHubConnection.findOneAndUpdate(
      { userId },
      {
        userId,
        accessToken: encrypt(tokenData.access_token),
        githubUserId: userData.id,
        githubUsername: userData.login,
        githubEmail: userData.email ?? null,
      },
      { upsert: true, new: true }
    );

    return NextResponse.redirect(`${origin}/account?github=connected`);
  } catch (err: any) {
    console.error("GitHub OAuth error:", err);
    return NextResponse.redirect(`${origin}/account?error=github_connection_failed`);
  }
}
