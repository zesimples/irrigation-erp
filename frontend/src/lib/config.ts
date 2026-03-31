export const APP_NAME = "Irrigation ERP Web";

export const ACCESS_COOKIE = "irri_access_token";
export const REFRESH_COOKIE = "irri_refresh_token";

type AppEnvironment = "development" | "test" | "staging" | "production";

function resolveAppEnvironment(): AppEnvironment {
  const candidate = (
    process.env.NEXT_PUBLIC_APP_ENV ??
    process.env.APP_ENV ??
    process.env.NODE_ENV ??
    "development"
  ).toLowerCase();

  if (
    candidate === "development" ||
    candidate === "test" ||
    candidate === "staging" ||
    candidate === "production"
  ) {
    return candidate;
  }

  throw new Error(
    `Invalid app environment '${candidate}'. Expected development/test/staging/production.`,
  );
}

export const APP_ENV = resolveAppEnvironment();

export function getBackendUrl() {
  const url = process.env.BACKEND_URL?.trim();
  if (!url) {
    throw new Error("BACKEND_URL environment variable is required");
  }

  const normalized = url.replace(/\/$/, "");
  try {
    const parsed = new URL(normalized);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("BACKEND_URL must use http or https");
    }
    return normalized;
  } catch {
    throw new Error(`Invalid BACKEND_URL: '${url}'`);
  }
}

export const PUBLIC_ROUTES = ["/login", "/forgot-password", "/reset-password"];

export const DEFAULT_DEMO_CREDENTIALS = {
  email: "admin@irri-erp.local",
  password: "ChangeMe123!",
};

export const AUTH_EXPOSE_RESET_TOKEN =
  process.env.NEXT_PUBLIC_AUTH_EXPOSE_RESET_TOKEN === "true";
