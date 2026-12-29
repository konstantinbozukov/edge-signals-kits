#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
execSync("npm run build", { cwd: root, stdio: "inherit" });
const tarball = execSync("npm pack --pack-destination /tmp", {
  cwd: root,
  encoding: "utf8",
}).trim();
const tgzPath = join("/tmp", tarball);

const work = await mkdtemp(join(tmpdir(), "cbp-pack-"));
try {
  execSync("npm init -y", { cwd: work, stdio: "ignore" });
  execSync(`npm install "${tgzPath}"`, { cwd: work, stdio: "inherit" });

  const proc = spawn(
    "npx",
    ["check-before-pay-mcp"],
    { cwd: work, stdio: ["pipe", "pipe", "pipe"] },
  );

  const send = (msg) => {
    proc.stdin.write(`${JSON.stringify(msg)}\n`);
  };

  send({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "pack-test", version: "1.0.0" },
    },
  });
  send({ jsonrpc: "2.0", method: "notifications/initialized" });
  send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  send({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "check_before_you_pay",
      arguments: {
        sellerUrl: "https://signals.edge.report/v1/gas",
        amountUsd: 1,
      },
    },
  });

  proc.stdin.end();

  const stdout = await new Promise((resolve, reject) => {
    let buf = "";
    proc.stdout.on("data", (d) => {
      buf += d;
    });
    proc.on("close", (code) => {
      if (code !== 0) reject(new Error(`MCP exited ${code}`));
      else resolve(buf);
    });
    proc.on("error", reject);
  });

  if (!stdout.includes("check_before_you_pay")) {
    throw new Error("tools/list did not expose check_before_you_pay");
  }
  if (!stdout.includes("payment_required")) {
    throw new Error("tool call without payer key should return payment_required");
  }
  console.log("pack smoke test ok");
} finally {
  await rm(work, { recursive: true, force: true });
}