// Take full-page screenshot to see all sidebar groups
import CDP from "chrome-remote-interface";
import { spawn } from "node:child_process";
import fs from "node:fs";

const PORT = 5182;
const CDP_PORT = 9335;
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = process.argv[2] || "C:/tmp/sidebar.png";

const loginResp = await fetch(`http://localhost:${PORT}/api/v1/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "Origin": `http://localhost:${PORT}` },
  body: JSON.stringify({ username: "crawler", password: "ChangeMe@123" }),
});
const loginData = await loginResp.json();
if (loginData.status !== "AUTHENTICATED") { console.error("login failed:", loginData); process.exit(1); }

const chrome = spawn(CHROME, [
  `--remote-debugging-port=${CDP_PORT}`,
  "--headless=new", "--disable-gpu", "--no-sandbox",
  `--user-data-dir=C:/tmp/chrome-sidebar-${Date.now()}`,
  "--window-size=1500,900",
  "about:blank",
], { stdio: ["ignore", "pipe", "pipe"] });

await new Promise(r => setTimeout(r, 3000));

const client = await CDP({ port: CDP_PORT });
const { Page, Runtime, Emulation } = client;
await Promise.all([Page.enable(), Runtime.enable()]);
await Emulation.setDeviceMetricsOverride({ width: 1500, height: 1100, deviceScaleFactor: 1, mobile: false });

await Page.navigate({ url: `http://localhost:${PORT}/login` });
await Page.loadEventFired();
await Runtime.evaluate({
  expression: `
    localStorage.setItem("agentx-access-token", ${JSON.stringify(loginData.accessToken)});
    localStorage.setItem("agentx-refresh-token", ${JSON.stringify(loginData.refreshToken)});
    localStorage.setItem("agentx-user", ${JSON.stringify(JSON.stringify({ userId: 3, username: "crawler", roles: loginData.roles, permissions: loginData.permissions, mustChangePassword: false }))});
    localStorage.setItem("agentx-locale", "vi");
    localStorage.removeItem("agentx-sidebar-collapsed"); // start fresh
  `,
});

await Page.navigate({ url: `http://localhost:${PORT}/` });
await Page.loadEventFired();
await new Promise(r => setTimeout(r, 2500));

// Expand all groups via JS so screenshot shows everything
await Runtime.evaluate({
  expression: `
    document.querySelectorAll('aside nav button').forEach(b => {
      const chevron = b.querySelector('svg');
      if (chevron && !chevron.classList.contains('rotate-90')) b.click();
    });
  `,
});
await new Promise(r => setTimeout(r, 500));

const { data: png } = await Page.captureScreenshot({ format: "png", clip: { x: 0, y: 0, width: 280, height: 1100, scale: 1 } });
fs.writeFileSync(OUT, Buffer.from(png, "base64"));
console.log("Saved:", OUT);

await client.close();
chrome.kill("SIGKILL");
process.exit(0);
