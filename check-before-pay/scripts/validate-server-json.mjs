#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import Ajv from "ajv";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const schemaUrl =
  "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json";

const serverJson = JSON.parse(
  readFileSync(join(root, "server.json"), "utf8"),
);
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

const schemaRes = await fetch(schemaUrl);
if (!schemaRes.ok) {
  console.error(`Failed to fetch MCP schema: ${schemaRes.status} ${schemaUrl}`);
  process.exit(1);
}
const schema = await schemaRes.json();
const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const ok = validate(serverJson);
if (!ok) {
  console.error("server.json failed MCP registry schema validation:");
  for (const err of validate.errors ?? []) {
    console.error(`  ${err.instancePath || "/"} ${err.message}`);
  }
  process.exit(1);
}

if (serverJson.$schema !== schemaUrl) {
  console.error(`server.json $schema must be ${schemaUrl}`);
  process.exit(1);
}

if (!pkg.mcpName) {
  console.error("package.json missing mcpName (required for MCP Registry npm verification).");
  process.exit(1);
}

if (pkg.mcpName !== serverJson.name) {
  console.error(
    `package.json mcpName (${pkg.mcpName}) must match server.json name (${serverJson.name}).`,
  );
  process.exit(1);
}

const npmPkg = serverJson.packages?.find((p) => p.registryType === "npm");
if (!npmPkg) {
  console.error("server.json must include an npm package entry.");
  process.exit(1);
}
if (npmPkg.identifier !== pkg.name) {
  console.error(
    `server.json npm identifier (${npmPkg.identifier}) must match package.json name (${pkg.name}).`,
  );
  process.exit(1);
}

if ((serverJson.description ?? "").length > 500) {
  console.error("server.json description exceeds 500 characters.");
  process.exit(1);
}

console.log("server.json and package.json MCP registry metadata: OK");