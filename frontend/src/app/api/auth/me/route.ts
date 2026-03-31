import { NextResponse } from "next/server";
import {
  attachSessionCookies,
  clearSessionCookies,
  resolveSessionUser,
} from "@/lib/server-auth";

export async function GET() {
  const { user, refreshed } = await resolveSessionUser();

  if (!user) {
    const response = NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    clearSessionCookies(response);
    return response;
  }

  const response = NextResponse.json({ user });
  if (refreshed) {
    attachSessionCookies(response, refreshed);
  }

  return response;
}
