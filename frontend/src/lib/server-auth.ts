import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, getBackendUrl } from "@/lib/config";
import { AuthBackendLoginResponse, AuthUser } from "@/lib/types";

interface TokenPair {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

function decodeJwtExpiry(token: string): number | undefined {
  try {
    const payload = token.split(".")[1];
    if (!payload) return undefined;

    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(Buffer.from(normalized, "base64").toString("utf8")) as {
      exp?: number;
    };

    return decoded.exp;
  } catch {
    return undefined;
  }
}

function secondsUntilExpiry(token: string, fallbackSeconds: number) {
  const exp = decodeJwtExpiry(token);
  if (!exp) return fallbackSeconds;
  const now = Math.floor(Date.now() / 1000);
  return Math.max(exp - now, 30);
}

export function clearSessionCookies(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE, "", {
    httpOnly: true,
    path: "/",
    maxAge: 0,
    sameSite: "lax",
  });

  response.cookies.set(REFRESH_COOKIE, "", {
    httpOnly: true,
    path: "/",
    maxAge: 0,
    sameSite: "lax",
  });
}

export function attachSessionCookies(
  response: NextResponse,
  tokens: Pick<TokenPair, "accessToken" | "refreshToken">,
) {
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: secondsUntilExpiry(tokens.accessToken, 15 * 60),
  });

  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: secondsUntilExpiry(tokens.refreshToken, 7 * 24 * 60 * 60),
  });
}

async function parseBackendResponse<T>(response: Response) {
  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json() : await response.text();

  return { payload: payload as T, isJson };
}

export async function backendFetch(path: string, init: RequestInit = {}) {
  const endpoint = `${getBackendUrl()}/${path.replace(/^\//, "")}`;
  return fetch(endpoint, {
    ...init,
    cache: "no-store",
  });
}

export async function refreshSession(refreshToken?: string | null) {
  if (!refreshToken) return null;

  const response = await backendFetch("auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (!response.ok) {
    return null;
  }

  const { payload } = await parseBackendResponse<AuthBackendLoginResponse>(response);
  return {
    accessToken: payload.accessToken,
    refreshToken: payload.refreshToken,
    user: payload.user,
  } satisfies TokenPair;
}

export async function getTokensFromCookies() {
  const cookieStore = await cookies();

  return {
    accessToken: cookieStore.get(ACCESS_COOKIE)?.value,
    refreshToken: cookieStore.get(REFRESH_COOKIE)?.value,
  };
}

export async function resolveSessionUser() {
  const { accessToken, refreshToken } = await getTokensFromCookies();

  if (!accessToken && !refreshToken) {
    return { user: null as AuthUser | null, refreshed: null as TokenPair | null };
  }

  const tryMe = async (token: string) => {
    const response = await backendFetch("auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });

    return response;
  };

  if (accessToken) {
    const meResponse = await tryMe(accessToken);
    if (meResponse.ok) {
      const { payload } = await parseBackendResponse<AuthUser>(meResponse);
      return { user: payload, refreshed: null as TokenPair | null };
    }
  }

  const refreshed = await refreshSession(refreshToken);
  if (!refreshed) {
    return { user: null as AuthUser | null, refreshed: null as TokenPair | null };
  }

  const meResponse = await tryMe(refreshed.accessToken);
  if (!meResponse.ok) {
    return { user: null as AuthUser | null, refreshed: null as TokenPair | null };
  }

  const { payload } = await parseBackendResponse<AuthUser>(meResponse);
  return {
    user: payload,
    refreshed,
  };
}

export async function proxyBackendWithAuth(request: Request, path: string[]) {
  const { accessToken, refreshToken } = await getTokensFromCookies();
  const search = new URL(request.url).search;
  const backendPath = `${path.join("/")}${search}`;

  if (!accessToken && !refreshToken) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }

  const bodyAllowed = !["GET", "HEAD"].includes(request.method.toUpperCase());
  const rawBody = bodyAllowed ? await request.text() : undefined;
  const body = rawBody && rawBody.length > 0 ? rawBody : undefined;

  const makeUpstreamRequest = async (token: string) => {
    const headers = new Headers();
    headers.set("Authorization", `Bearer ${token}`);

    const requestId = request.headers.get("x-request-id") ?? randomUUID();
    headers.set("x-request-id", requestId);

    const forwardedHeaders = [
      "content-type",
      "idempotency-key",
      "x-idempotency-key",
      "accept",
    ];
    forwardedHeaders.forEach((headerName) => {
      const value = request.headers.get(headerName);
      if (value) headers.set(headerName, value);
    });

    return backendFetch(backendPath, {
      method: request.method,
      headers,
      body,
    });
  };

  const convertResponse = async (
    upstream: Response,
    refreshedTokens: TokenPair | null,
  ) => {
    const contentType = upstream.headers.get("content-type") ?? "";
    const status = upstream.status;

    const responseBody = await upstream.arrayBuffer();
    const requestId = upstream.headers.get("x-request-id");
    const response = new NextResponse(responseBody, {
      status,
      headers: {
        "content-type": contentType || "application/json",
        ...(requestId ? { "x-request-id": requestId } : {}),
      },
    });

    if (refreshedTokens) {
      attachSessionCookies(response, refreshedTokens);
    }

    if (status === 401) {
      clearSessionCookies(response);
    }

    return response;
  };

  if (accessToken) {
    const upstream = await makeUpstreamRequest(accessToken);
    if (upstream.status !== 401) {
      return convertResponse(upstream, null);
    }
  }

  const refreshed = await refreshSession(refreshToken);
  if (!refreshed) {
    const response = NextResponse.json({ message: "Session expired" }, { status: 401 });
    clearSessionCookies(response);
    return response;
  }

  const retry = await makeUpstreamRequest(refreshed.accessToken);
  return convertResponse(retry, refreshed);
}
