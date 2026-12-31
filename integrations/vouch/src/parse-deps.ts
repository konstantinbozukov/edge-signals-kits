import type { Ecosystem } from "./catalog.js";
import { ParseDepsError } from "./parse-deps-error.js";

export interface PackageRef {
  ecosystem: Ecosystem;
  name: string;
  version?: string;
  reason: "added" | "version-changed";
}

const PKG_DEP_FIELDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
] as const;

function parseJsonObject(
  text: string,
  label: string,
): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new ParseDepsError(
      `${label} is not valid JSON (${err instanceof Error ? err.message : String(err)}).`,
    );
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ParseDepsError(`${label} must be a JSON object.`);
  }
  return parsed as Record<string, unknown>;
}

function readDepSections(
  pkg: Record<string, unknown>,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const field of PKG_DEP_FIELDS) {
    const section = pkg[field];
    if (!section || typeof section !== "object" || Array.isArray(section)) {
      continue;
    }
    for (const [name, spec] of Object.entries(section)) {
      if (typeof spec === "string") {
        out.set(name, spec);
      }
    }
  }
  return out;
}

/** package name from lockfile path (incl. nested and scoped). */
export function lockEntryName(lockPath: string, entry?: { name?: string }): string {
  if (entry?.name && typeof entry.name === "string") {
    return entry.name;
  }
  const marker = "node_modules/";
  const idx = lockPath.lastIndexOf(marker);
  if (idx === -1) return lockPath;
  return lockPath.slice(idx + marker.length);
}

export function packagesFromPackageLock(
  lock: Record<string, unknown>,
): Map<string, string> {
  const lockVersion = lock.lockfileVersion;
  if (lockVersion === 3 || lock.packages) {
    const packages = lock.packages;
    if (!packages || typeof packages !== "object") {
      throw new ParseDepsError("package-lock v3 missing packages object.");
    }
    const out = new Map<string, string>();
    for (const [path, meta] of Object.entries(packages)) {
      if (!path || path === "") continue;
      if (!meta || typeof meta !== "object") continue;
      const rec = meta as { version?: string; name?: string };
      if (!rec.version) continue;
      const name = lockEntryName(path, rec);
      out.set(name, rec.version);
    }
    return out;
  }

  if (lock.dependencies && typeof lock.dependencies === "object") {
    const out = new Map<string, string>();
    const walk = (deps: Record<string, unknown>) => {
      for (const [name, meta] of Object.entries(deps)) {
        if (!meta || typeof meta !== "object") continue;
        const rec = meta as { version?: string; dependencies?: Record<string, unknown> };
        if (rec.version) out.set(name, rec.version);
        if (rec.dependencies) walk(rec.dependencies);
      }
    };
    walk(lock.dependencies as Record<string, unknown>);
    return out;
  }

  throw new ParseDepsError(
    "Unsupported package-lock.json format (need lockfileVersion 2/3 or dependencies tree).",
  );
}

export function diffPackageMaps(
  before: Map<string, string>,
  after: Map<string, string>,
  ecosystem: Ecosystem,
): PackageRef[] {
  const out: PackageRef[] = [];
  for (const [name, afterVersion] of after) {
    const beforeVersion = before.get(name);
    if (beforeVersion === undefined) {
      out.push({ ecosystem, name, version: afterVersion, reason: "added" });
    } else if (beforeVersion !== afterVersion) {
      out.push({
        ecosystem,
        name,
        version: afterVersion,
        reason: "version-changed",
      });
    }
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

export function comparePackageJsonFiles(
  beforeText: string,
  afterText: string,
  lockAfterText?: string,
): PackageRef[] {
  const before = readDepSections(parseJsonObject(beforeText, "before package.json"));
  const after = readDepSections(parseJsonObject(afterText, "after package.json"));

  let lockedVersions: Map<string, string> | undefined;
  if (lockAfterText) {
    lockedVersions = packagesFromPackageLock(
      parseJsonObject(lockAfterText, "after package-lock.json"),
    );
  }

  const beforeVersions = new Map<string, string>();
  const afterVersions = new Map<string, string>();

  for (const [name, spec] of before) {
    beforeVersions.set(name, spec);
  }
  for (const [name, spec] of after) {
    afterVersions.set(name, spec);
    if (lockedVersions?.has(name)) {
      afterVersions.set(name, lockedVersions.get(name)!);
    } else if (!/^[~^<>*=]/.test(spec) && spec.trim()) {
      afterVersions.set(name, spec.replace(/^[^\d]*/, "") || spec);
    }
  }

  const refs: PackageRef[] = [];
  for (const [name, afterSpec] of after) {
    const prev = before.get(name);
    if (prev === undefined) {
      refs.push({
        ecosystem: "npm",
        name,
        version: afterVersions.get(name),
        reason: "added",
      });
    } else if (prev !== afterSpec) {
      refs.push({
        ecosystem: "npm",
        name,
        version: afterVersions.get(name),
        reason: "version-changed",
      });
    }
  }
  return refs;
}

export function comparePackageLockFiles(
  beforeText: string,
  afterText: string,
): PackageRef[] {
  const before = packagesFromPackageLock(
    parseJsonObject(beforeText, "before package-lock.json"),
  );
  const after = packagesFromPackageLock(
    parseJsonObject(afterText, "after package-lock.json"),
  );
  return diffPackageMaps(before, after, "npm");
}

export function mergePackageRefs(lists: PackageRef[][]): PackageRef[] {
  const byKey = new Map<string, PackageRef>();
  for (const list of lists) {
    for (const p of list) {
      const key = `${p.ecosystem}:${p.name}`;
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, p);
        continue;
      }
      if (p.version && (!existing.version || existing.reason === "version-changed")) {
        byKey.set(key, p);
      }
    }
  }
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function parseExplicitList(
  ecosystem: Ecosystem,
  csv: string,
): PackageRef[] {
  return csv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name) => ({ ecosystem, name, reason: "added" as const }));
}

/** @deprecated Raw unified diffs are unreliable — use compare*Files or git-based resolution. */
export function parseLockOrPackageDiff(_diffText: string): PackageRef[] {
  throw new ParseDepsError(
    "Raw unified diffs cannot be interpreted reliably. Use --git-base with before/after JSON files, or --before-package-json / --after-package-json (and lockfile pairs).",
  );
}