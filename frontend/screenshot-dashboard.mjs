// Take screenshot of dashboard 1 via CDP, post-login
import CDP from "chrome-remote-interface";
import { spawn } from "node:child_process";
import fs from "node:fs";

const PORT = 5182;
const CDP_PORT = 9334;
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = process.argv[2] || "C:/tmp/dashboard.png";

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
  `--user-data-dir=C:/tmp/chrome-shot-${Date.now()}`,
  "--window-size=1500,900",
  "about:blank",
], { stdio: ["ignore", "pipe", "pipe"] });

await new Promise(r => setTimeout(r, 3000));

const client = await CDP({ port: CDP_PORT });
const { Page, Runtime, Network, Emulation } = client;
await Promise.all([Page.enable(), Runtime.enable(), Network.enable()]);
await Emulation.setDeviceMetricsOverride({ width: 1500, height: 900, deviceScaleFactor: 1, mobile: false });

await Page.navigate({ url: `http://localhost:${PORT}/login` });
await Page.loadEventFired();
await Runtime.evaluate({
  expression: `
    localStorage.setItem("agentx-access-token", ${JSON.stringify(loginData.accessToken)});
    localStorage.setItem("agentx-refresh-token", ${JSON.stringify(loginData.refreshToken)});
    localStorage.setItem("agentx-user", ${JSON.stringify(JSON.stringify({ userId: 3, username: "crawler", roles: loginData.roles, permissions: loginData.permissions, mustChangePassword: false }))});
    localStorage.setItem("agentx-locale", "vi");
  `,
});

await Page.navigate({ url: `http://localhost:${PORT}/dashboards/1` });
await Page.loadEventFired();
await new Promise(r => setTimeout(r, 3500)); // wait widget data fetch

const { data: png } = await Page.captureScreenshot({ format: "png", clip: { x: 0, y: 0, width: 1500, height: 600, scale: 1 } });
fs.writeFileSync(OUT, Buffer.from(png, "base64"));
console.log("Saved:", OUT);

// Inspect the first KPI card geometry: should not have scrollbar
const { result } = await Runtime.evaluate({
  expression: `
    (function() {
      const cards = document.querySelectorAll(".grid > div");
      const out = [];
      cards.forEach((c, i) => {
        if (i >= 4) return;
        const r = c.getBoundingClientRect();
        const inner = c.querySelector(".flex-1");
        const innerRect = inner ? inner.getBoundingClientRect() : null;
        const scrolling = inner ? inner.scrollHeight > inner.clientHeight : false;
        out.push({ i, w: Math.round(r.width), h: Math.round(r.height), innerH: innerRect ? Math.round(innerRect.height) : null, scrolling });
      });
      return JSON.stringify(out);
    })()
  `,
  returnByValue: true,
});
console.log("KPI card geometry:", result.value);

await client.close();
chrome.kill("SIGKILL");
process.exit(0);
