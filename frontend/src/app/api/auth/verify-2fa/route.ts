import { NextResponse } from "next/server";
import { attachSessionCookies, backendFetch } from "@/lib/server-auth";
import { AuthBackendLoginResponse } from "@/lib/types";

export async function POST(request: Request) {
  const body = await request.json();

  const backendResponse = await backendFetch("auth/verify-2fa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const contentType = backendResponse.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await backendResponse.json()
    : await backendResponse.text();

  if (!backendResponse.ok) {
    return NextResponse.json(payload, { status: backendResponse.status });
  }

  const loginPayload = payload as AuthBackendLoginResponse;
  const response = NextResponse.json({ user: loginPayload.user });

  attachSessionCookies(response, {
    accessToken: loginPayload.accessToken,
    refreshToken: loginPayload.refreshToken,
  });

  return response;
}
