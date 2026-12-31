import { describe, expect, it } from "vitest";
import {
  parseExplicitList,
  parseLockOrPackageDiff,
} from "../src/parse-deps.js";

describe("parseLockOrPackageDiff", () => {
  it("collects added npm deps from package.json diff", () => {
    const diff = `
@@
   "dependencies": {
-    "left-pad": "^1.0.0",
+    "left-pad": "^1.0.1",
+    "lodash": "^4.17.21",
   }
`;
    const out = parseLockOrPackageDiff(diff);
    expect(out.map((p) => p.name)).toEqual(["lodash"]);
  });

  it("collects new lockfile packages", () => {
    const diff = `
+    "node_modules/evil-pkg": {
+      "version": "1.0.0",
`;
    const out = parseLockOrPackageDiff(diff);
    expect(out[0]?.name).toBe("evil-pkg");
  });
});

describe("parseExplicitList", () => {
  it("splits csv", () => {
    expect(parseExplicitList("pypi", "requests, flask").map((p) => p.name)).toEqual(
      ["requests", "flask"],
    );
  });
});