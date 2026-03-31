import { NextResponse } from "next/server";
import { proxyBackendWithAuth } from "@/lib/server-auth";

async function handle(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;

  if (!path || path.length === 0) {
    return NextResponse.json({ message: "Missing backend path" }, { status: 400 });
  }

  return proxyBackendWithAuth(request, path);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
