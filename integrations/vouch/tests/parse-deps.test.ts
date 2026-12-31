import { describe, expect, it } from "vitest";
import { ParseDepsError } from "../src/parse-deps-error.js";
import {
  comparePackageJsonFiles,
  comparePackageLockFiles,
  lockEntryName,
  packagesFromPackageLock,
  parseExplicitList,
  parseLockOrPackageDiff,
} from "../src/parse-deps.js";

describe("comparePackageJsonFiles", () => {
  it("detects new deps but not license/scripts changes", () => {
    const before = JSON.stringify({
      name: "app",
      license: "MIT",
      dependencies: { "left-pad": "^1.0.0" },
    });
    const after = JSON.stringify({
      name: "app",
      license: "Apache-2.0",
      scripts: { test: "vitest" },
      dependencies: { "left-pad": "^1.0.1", lodash: "^4.17.21" },
    });
    const out = comparePackageJsonFiles(before, after);
    expect(out.map((p) => p.name).sort()).toEqual(["left-pad", "lodash"]);
    expect(out.find((p) => p.name === "left-pad")?.reason).toBe("version-changed");
  });
});

describe("comparePackageLockFiles", () => {
  it("detects nested and scoped packages with versions", () => {
    const before = JSON.stringify({
      lockfileVersion: 3,
      packages: {
        "node_modules/@scope/pkg": { version: "1.0.0", name: "@scope/pkg" },
        "node_modules/foo": { version: "2.0.0" },
      },
    });
    const after = JSON.stringify({
      lockfileVersion: 3,
      packages: {
        "node_modules/@scope/pkg": { version: "1.0.1", name: "@scope/pkg" },
        "node_modules/foo": { version: "2.0.0" },
        "node_modules/foo/node_modules/nested": { version: "0.1.0", name: "nested" },
      },
    });
    const out = comparePackageLockFiles(before, after);
    expect(out.map((p) => `${p.name}@${p.version}`).sort()).toEqual(
      ["@scope/pkg@1.0.1", "nested@0.1.0"].sort(),
    );
  });

  it("parses minified lockfile JSON", () => {
    const lock = '{"lockfileVersion":3,"packages":{"node_modules/a":{"version":"1.0.0"}}}';
    const map = packagesFromPackageLock(JSON.parse(lock));
    expect(map.get("a")).toBe("1.0.0");
  });
});

describe("lockEntryName", () => {
  it("handles nested paths", () => {
    expect(
      lockEntryName("node_modules/foo/node_modules/bar", { name: "bar" }),
    ).toBe("bar");
  });
});

describe("parseLockOrPackageDiff", () => {
  it("fails closed", () => {
    expect(() => parseLockOrPackageDiff("+\"lodash\"")).toThrow(ParseDepsError);
  });
});

describe("parseExplicitList", () => {
  it("splits csv", () => {
    expect(parseExplicitList("pypi", "requests, flask").map((p) => p.name)).toEqual(
      ["requests", "flask"],
    );
  });
});