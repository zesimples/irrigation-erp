import { NextResponse } from "next/server";
import { backendFetch } from "@/lib/server-auth";

export async function GET() {
  const backendResponse = await backendFetch("auth/password-policy", {
    method: "GET",
  });

  const contentType = backendResponse.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await backendResponse.json()
    : await backendResponse.text();

  return NextResponse.json(payload, { status: backendResponse.status });
}
