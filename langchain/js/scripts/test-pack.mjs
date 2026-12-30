#!/usr/bin/env node
import { execSync } from "node:child_process";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { generatePrivateKey } from "viem/accounts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const runnerSrc = join(root, "scripts/pack-paid-call.mjs");
const fixtures = join(root, "../../shared/fixtures/openapi-examples.json");
const privateKey = generatePrivateKey();

execSync("npm run build", { cwd: root, stdio: "inherit" });
const tarball = execSync("npm pack --pack-destination /tmp", {
  cwd: root,
  encoding: "utf8",
}).trim();
const tgzPath = join("/tmp", tarball);

async function installAndRun(label, extraDeps = "") {
  const work = await mkdtemp(join(tmpdir(), "langchain-js-pack-"));
  try {
    execSync("npm init -y", { cwd: work, stdio: "ignore" });
    execSync(
      `npm install "${tgzPath}" @langchain/core @x402/fetch @x402/evm viem ${extraDeps}`.trim(),
      { cwd: work, stdio: "inherit" },
    );
    const runner = join(work, "pack-paid-call.mjs");
    await copyFile(runnerSrc, runner);
    await copyFile(
      join(root, "../../shared/ts/pack-fake-shop.mjs"),
      join(work, "pack-fake-shop.mjs"),
    );
    execSync(`node "${runner}"`, {
      cwd: work,
      stdio: "inherit",
      env: {
        ...process.env,
        PACK_TEST_PRIVATE_KEY: privateKey,
        PACK_FIXTURES_PATH: fixtures,
      },
    });
    console.log(`${label}: ok`);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

await installAndRun("langchain js pack test");