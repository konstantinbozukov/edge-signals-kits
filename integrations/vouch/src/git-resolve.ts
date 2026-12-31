import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { ParseDepsError } from "./parse-deps-error.js";
import {
  comparePackageJsonFiles,
  comparePackageLockFiles,
  mergePackageRefs,
  type PackageRef,
} from "./parse-deps.js";

export function readTextFile(path: string, label: string): string {
  if (!existsSync(path)) {
    throw new ParseDepsError(`${label} not found: ${path}`);
  }
  return readFileSync(path, "utf8");
}

export function resolveWorkspacePath(path: string, workspaceRoot: string): string {
  if (isAbsolute(path)) return path;
  return resolve(workspaceRoot, path);
}

export function tryGitShow(
  gitRef: string,
  filePath: string,
  gitWorkTree?: string,
): string | null {
  try {
    const args = gitWorkTree
      ? ["-C", gitWorkTree, "show", `${gitRef}:${filePath}`]
      : ["show", `${gitRef}:${filePath}`];
    return execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    return null;
  }
}

export function packagesFromGitCompare(opts: {
  gitBase: string;
  workspaceRoot?: string;
  packageJson?: string;
  packageLock?: string;
}): PackageRef[] {
  const root = opts.workspaceRoot ?? process.cwd();
  const pkgPath = opts.packageJson ?? "package.json";
  const lockPath = opts.packageLock ?? "package-lock.json";
  const lists: PackageRef[][] = [];

  const beforePkg = tryGitShow(opts.gitBase, pkgPath, root);
  const afterPkgPath = resolveWorkspacePath(pkgPath, root);
  if (beforePkg !== null && existsSync(afterPkgPath)) {
    const afterPkg = readTextFile(afterPkgPath, "package.json");
    const lockAfter = existsSync(resolveWorkspacePath(lockPath, root))
      ? readTextFile(resolveWorkspacePath(lockPath, root), "package-lock.json")
      : undefined;
    lists.push(comparePackageJsonFiles(beforePkg, afterPkg, lockAfter));
  }

  const beforeLock = tryGitShow(opts.gitBase, lockPath, root);
  const afterLockPath = resolveWorkspacePath(lockPath, root);
  if (beforeLock !== null && existsSync(afterLockPath)) {
    const afterLock = readTextFile(afterLockPath, "package-lock.json");
    lists.push(comparePackageLockFiles(beforeLock, afterLock));
  }

  if (lists.length === 0) {
    throw new ParseDepsError(
      `Could not load ${pkgPath} or ${lockPath} from git ref ${opts.gitBase} and the workspace.`,
    );
  }

  return mergePackageRefs(lists);
}