// Crawler: open headless Chrome, login admin, visit each route, capture:
//   - JS console errors / warnings
//   - DOM containing raw i18n keys (pattern: word.word.word) — likely missing
//   - Failed network requests
//
// Usage: node crawl-routes.mjs <fe-port> <routes-file>
import CDP from "chrome-remote-interface";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";

const PORT = Number(process.argv[2] || 5182);
const ROUTES_FILE = process.argv[3] || "/tmp/routes-crawl.txt";
const CDP_PORT = 9333;
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";

const routes = fs.readFileSync(ROUTES_FILE, "utf-8").split("\n").filter(r => r.trim());
console.log(`[crawl] ${routes.length} routes to visit on http://localhost:${PORT}`);

// Get admin token via direct API call
const loginResp = await fetch(`http://localhost:${PORT}/api/v1/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "Origin": `http://localhost:${PORT}` },
  body: JSON.stringify({ username: "crawler", password: "ChangeMe@123" }),
});
const loginData = await loginResp.json();
if (loginData.status !== "AUTHENTICATED") {
  console.error("[crawl] login failed:", loginData);
  process.exit(1);
}
console.log("[crawl] logged in, token len =", loginData.accessToken.length);

// Spawn Chrome with remote debugging
const chrome = spawn(CHROME, [
  `--remote-debugging-port=${CDP_PORT}`,
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  `--user-data-dir=C:/tmp/chrome-crawl-${Date.now()}`,
  "about:blank",
], { stdio: ["ignore", "pipe", "pipe"] });

// Wait Chrome ready
await new Promise(r => setTimeout(r, 3000));

const client = await CDP({ port: CDP_PORT });
const { Page, Runtime, Network, Console, Log } = client;
await Promise.all([Page.enable(), Runtime.enable(), Network.enable(), Console.enable(), Log.enable()]);

// Storage will be populated via JS evaluation on first navigation
const reportByRoute = {};
let currentRoute = "(none)";

Runtime.consoleAPICalled(({ type, args }) => {
  if (type !== "error" && type !== "warning") return;
  const msg = args.map(a => a.value ?? a.description ?? "").join(" ");
  reportByRoute[currentRoute] = reportByRoute[currentRoute] || { errors: [], rawKeys: new Set(), failed4xx: [] };
  reportByRoute[currentRoute].errors.push(`[${type}] ${msg}`);
});

Log.entryAdded(({ entry }) => {
  if (entry.level !== "error" && entry.level !== "warning") return;
  if ((entry.text || "").includes("Failed to load resource")) {
    reportByRoute[currentRoute] = reportByRoute[currentRoute] || { errors: [], rawKeys: new Set(), failed4xx: [] };
    reportByRoute[currentRoute].failed4xx.push(`[${entry.level}] ${entry.url || ""} — ${entry.text}`);
  }
});

Network.responseReceived(({ response }) => {
  if (response.status >= 400 && response.url.includes("/api/")) {
    reportByRoute[currentRoute] = reportByRoute[currentRoute] || { errors: [], rawKeys: new Set(), failed4xx: [] };
    reportByRoute[currentRoute].failed4xx.push(`${response.status} ${response.url}`);
  }
});

// Bootstrap auth token in localStorage by visiting root first
await Page.navigate({ url: `http://localhost:${PORT}/login` });
await Page.loadEventFired();
await Runtime.evaluate({
  expression: `
    localStorage.setItem("agentx-access-token", ${JSON.stringify(loginData.accessToken)});
    localStorage.setItem("agentx-refresh-token", ${JSON.stringify(loginData.refreshToken)});
    localStorage.setItem("agentx-user", ${JSON.stringify(JSON.stringify({
      userId: 1, username: "admin", email: "admin@agentx.local",
      roles: loginData.roles, permissions: loginData.permissions, mustChangePassword: false,
    }))});
    localStorage.setItem("agentx-locale", "vi");
  `,
});

async function visit(route) {
  currentRoute = route;
  const url = `http://localhost:${PORT}${route}`;
  try {
    const navP = Page.loadEventFired();
    await Page.navigate({ url });
    await Promise.race([navP, new Promise(r => setTimeout(r, 8000))]);
    await new Promise(r => setTimeout(r, 1500)); // settle React renders + queries
    // Scan DOM for raw i18n keys (pattern word.word with no spaces, length > 5)
    const { result } = await Runtime.evaluate({
      expression: `
        (function() {
          const txt = document.body ? document.body.innerText : "";
          const matches = txt.match(/\\b([a-z_]+\\.[a-z_]+(?:\\.[a-z_]+)*)\\b/g) || [];
          // Filter: keys typically start with known prefixes
          const prefixes = ["common","auth","servers","databases","applications","users","contracts","notifications","incidents","runbooks","dashboards","reports","discovery","monitoring","itsm","security_events","auth_providers","credentials","import","export","sidebar","app","validation","mfa","change_password","rca","lifecycle","ci","sslcerts","cloud","storage","networkDevices","networkdevices","ssl","software","license","profile","error","relationships","dependency","graph","tags","audit","health","subscriptions","topbar","language","filter","actions","fields","status","yes","no","loading","saving","creating","updating","deleting","searching","sort","pagination","table","empty","required","invalid","optional","placeholder","title","subtitle","description","menu","nav","alert","toast","button","label","tooltip","help","hint","warning","info","success","danger","cancel","confirm","save","ok","close","back","reset","clear","add","remove","edit","update","delete","copy","duplicate","preview","download","upload","upgrade","downgrade","enable","disable","activate","deactivate","lock","unlock","login","logout","register","forgot","reset_password","change_password","verify","email","password","new_password","old_password","confirm_password","otp","2fa","ssl_certificates","software_licenses","cloud_resources","network_devices"];
          const seen = new Set();
          for (const m of matches) {
            const p = m.split(".")[0];
            if (prefixes.includes(p)) seen.add(m);
          }
          return Array.from(seen);
        })()
      `,
      returnByValue: true,
    });
    const found = result.value || [];
    if (found.length) {
      reportByRoute[currentRoute] = reportByRoute[currentRoute] || { errors: [], rawKeys: new Set(), failed4xx: [] };
      for (const k of found) reportByRoute[currentRoute].rawKeys.add(k);
    }
    console.log(`[${route}] keys=${found.length} errors=${(reportByRoute[currentRoute]?.errors||[]).length}`);
  } catch (e) {
    console.error(`[crawl] error visiting ${route}:`, e.message);
  }
}

for (const route of routes) {
  await visit(route);
}

console.log("\n========== REPORT ==========\n");
for (const [route, r] of Object.entries(reportByRoute)) {
  const keys = Array.from(r.rawKeys);
  if (keys.length === 0 && r.errors.length === 0 && r.failed4xx.length === 0) continue;
  console.log(`\n--- ${route} ---`);
  if (keys.length) console.log("  Raw i18n keys in DOM:", keys.join(", "));
  if (r.errors.length) {
    console.log("  Console:");
    r.errors.slice(0, 5).forEach(e => console.log("   ", e.slice(0, 200)));
  }
  if (r.failed4xx.length) {
    console.log("  Failed:");
    r.failed4xx.slice(0, 5).forEach(e => console.log("   ", e.slice(0, 200)));
  }
}
console.log("\n========== END ==========\n");

await client.close();
chrome.kill("SIGKILL");
process.exit(0);
