import type { Ecosystem } from "./catalog.js";

export interface PackageRef {
  ecosystem: Ecosystem;
  name: string;
  version?: string;
}

const JSON_DEP_LINE = /^\+\s*"((?:@[^/]+\/[^"]+)|[^"]+)":\s*/;
const LOCK_PKG_LINE = /^\+\s*"node_modules\/((?:@[^/]+\/[^"]+)|[^"]+)":\s*\{/;

function removedNamesFromDiff(text: string): Set<string> {
  const removed = new Set<string>();
  for (const line of text.split("\n")) {
    const m =
      line.match(/^\-\s*"((?:@[^/]+\/[^"]+)|[^"]+)":\s*/) ??
      line.match(/^\-\s*"node_modules\/((?:@[^/]+\/[^"]+)|[^"]+)":\s*\{/);
    if (m) removed.add(m[1]!);
  }
  return removed;
}

/** Added dependency names from a unified diff of package.json or package-lock.json. */
export function parseLockOrPackageDiff(
  diffText: string,
  ecosystem: Ecosystem = "npm",
): PackageRef[] {
  const removed = removedNamesFromDiff(diffText);
  const seen = new Set<string>();
  const out: PackageRef[] = [];

  for (const line of diffText.split("\n")) {
    let name: string | undefined;
    const lock = line.match(LOCK_PKG_LINE);
    const dep = line.match(JSON_DEP_LINE);
    if (lock) name = lock[1];
    else if (dep && !dep[1]!.startsWith("node_modules/")) name = dep[1];
    else continue;

    if (removed.has(name) || seen.has(name)) continue;
    seen.add(name);
    out.push({ ecosystem, name });
  }

  return out;
}

export function parseExplicitList(
  ecosystem: Ecosystem,
  csv: string,
): PackageRef[] {
  return csv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name) => ({ ecosystem, name }));
}

export function mergePackageRefs(lists: PackageRef[][]): PackageRef[] {
  const seen = new Set<string>();
  const out: PackageRef[] = [];
  for (const list of lists) {
    for (const p of list) {
      const key = `${p.ecosystem}:${p.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}