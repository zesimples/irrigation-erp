import { NextResponse } from "next/server";
import { attachSessionCookies, backendFetch } from "@/lib/server-auth";
import {
  AuthBackendLoginResponse,
  AuthTwoFactorChallengeResponse,
} from "@/lib/types";

export async function POST(request: Request) {
  const body = await request.json();

  let backendResponse: Response;
  try {
    backendResponse = await backendFetch("auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return NextResponse.json(
      {
        message:
          "Backend authentication service is unreachable. Confirm backend is running on BACKEND_URL.",
      },
      { status: 503 },
    );
  }

  const contentType = backendResponse.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await backendResponse.json()
    : await backendResponse.text();

  if (!backendResponse.ok) {
    return NextResponse.json(payload, { status: backendResponse.status });
  }

  const loginPayload = payload as
    | AuthBackendLoginResponse
    | AuthTwoFactorChallengeResponse;

  if ("requiresTwoFactor" in loginPayload && loginPayload.requiresTwoFactor) {
    return NextResponse.json(loginPayload);
  }

  const response = NextResponse.json({
    user: loginPayload.user,
    requiresTwoFactor: false,
  });

  attachSessionCookies(response, {
    accessToken: loginPayload.accessToken,
    refreshToken: loginPayload.refreshToken,
  });

  return response;
}
