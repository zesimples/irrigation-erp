import { chromium } from "playwright-core";
import path from "node:path";

const baseUrl = "http://localhost:3001";
const screenshotDir = path.resolve("screenshots");

const browser = await chromium.launch({
  headless: true,
  executablePath: "/usr/bin/brave-browser",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const page = await browser.newPage({ viewport: { width: 1660, height: 980 } });

try {
  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "admin@irri-erp.local");
  await page.fill('input[type="password"]', "ChangeMe123!");
  await page.click('button:has-text("Sign in")');
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await page.waitForTimeout(1500);

  await page.screenshot({
    path: path.join(screenshotDir, "dashboard.png"),
    fullPage: true,
  });

  await page.goto(`${baseUrl}/crm/clients`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);

  await page.screenshot({
    path: path.join(screenshotDir, "crm-clients.png"),
    fullPage: true,
  });
} finally {
  await browser.close();
}
