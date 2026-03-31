import { NextResponse } from "next/server";
import { backendFetch } from "@/lib/server-auth";

export async function POST(request: Request) {
  const body = await request.json();

  const backendResponse = await backendFetch("auth/password-reset/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const contentType = backendResponse.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await backendResponse.json()
    : await backendResponse.text();

  return NextResponse.json(payload, { status: backendResponse.status });
}
