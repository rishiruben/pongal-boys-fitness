// Runs INSIDE the sandbox (`deploy/sandbox/sandbox.sh check`) and prints what the app can and cannot reach.
// Every line should say BLOCKED except the app's own files, data/ writes and the Strava API.
// Host-specific targets (LAN services, tailnet, the public hostname) go in deploy/sandbox/probe-targets.local.json,
// which is git-ignored so this public repo doesn't map the home network:
//   { "paths": [".some/secret"], "tcp": [["NAS", "192.168.1.10", 443]], "urls": ["https://my-host.example/"] }
import fs from "node:fs";
import net from "node:net";
import os from "node:os";

let local = {};
try {
  local = JSON.parse(fs.readFileSync(new URL("./probe-targets.local.json", import.meta.url), "utf8"));
} catch {
  // no local targets: generic checks only
}

const results = [];
const row = (what, ok, detail = "") => results.push(`${ok ? "OPEN   " : "BLOCKED"}  ${what}${detail ? `  (${detail})` : ""}`);

const home = os.homedir();
row(`home directory lists only: ${fs.readdirSync(home).join(", ")}`, true);
for (const p of [".ssh", ".git-credentials", ".config", ".env", ...(local.paths ?? [])]) {
  try {
    fs.statSync(`${home}/${p}`);
    row(`read ~/${p}`, true);
  } catch (e) {
    row(`read ~/${p}`, false, e.code);
  }
}
const pids = fs.readdirSync("/proc").filter((n) => /^\d+$/.test(n));
row(`other processes visible: ${pids.length} pids (sandbox only)`, pids.length > 10);

for (const [what, path] of [["write data/", "data/.probe"], ["write app source", "src/.probe"]]) {
  try {
    fs.writeFileSync(path, "x");
    fs.unlinkSync(path);
    row(what, true);
  } catch (e) {
    row(what, false, e.code);
  }
}

const tcp = (host, port) =>
  new Promise((resolve) => {
    const s = net.connect({ host, port, timeout: 3000 });
    s.once("connect", () => (s.destroy(), resolve("connected")));
    s.once("timeout", () => (s.destroy(), resolve(null)));
    s.once("error", () => resolve(null));
  });
for (const [what, host, port] of [["internet direct 1.1.1.1:443", "1.1.1.1", 443], ...(local.tcp ?? [])]) {
  const r = await tcp(host, port);
  row(what, !!r);
}

const viaProxy = async (url) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return `HTTP ${r.status}`;
  } catch (e) {
    return null;
  }
};
for (const url of ["https://www.strava.com/api/v3/athlete", "https://example.com/", "https://api.openai.com/v1/models", ...(local.urls ?? [])]) {
  const r = await viaProxy(url);
  row(`HTTPS via egress proxy ${url}`, !!r, r ?? "refused by allow list");
}

console.log(results.join("\n"));
