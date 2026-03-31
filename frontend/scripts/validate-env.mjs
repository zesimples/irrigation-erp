#!/usr/bin/env node

const required = ["BACKEND_URL"];

for (const key of required) {
  if (!process.env[key] || process.env[key].trim().length === 0) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

try {
  const backendUrl = new URL(process.env.BACKEND_URL);
  if (!["http:", "https:"].includes(backendUrl.protocol)) {
    throw new Error("BACKEND_URL must use http:// or https://");
  }
} catch (error) {
  console.error(`Invalid BACKEND_URL: ${error.message}`);
  process.exit(1);
}

const appEnv = (
  process.env.NEXT_PUBLIC_APP_ENV ||
  process.env.APP_ENV ||
  process.env.NODE_ENV ||
  "development"
).toLowerCase();

const allowed = new Set(["development", "test", "staging", "production"]);
if (!allowed.has(appEnv)) {
  console.error(
    `Invalid app environment '${appEnv}'. Allowed: development, test, staging, production.`,
  );
  process.exit(1);
}

console.log(`Environment validation OK (${appEnv})`);
