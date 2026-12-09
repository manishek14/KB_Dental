import { spawnSync } from "node:child_process";
import path from "node:path";
import { existsSync } from "node:fs";

const repoRoot = path.resolve(new URL("..", import.meta.url).pathname);

function resolvedDatabaseUrl() {
  const raw = process.env.DATABASE_URL || "";
  if (!raw.startsWith("file:")) return raw;
  const filePath = raw.slice("file:".length);
  if (path.isAbsolute(filePath)) return raw;
  return `file:${path.resolve(process.cwd(), filePath)}`;
}

const prismaCli = path.join(repoRoot, "node_modules", "prisma", "build", "index.js");
if (!existsSync(prismaCli)) {
  console.error(
    "ERROR: prisma CLI not found at node_modules/prisma/build/index.js — run `pnpm install` first."
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const result = spawnSync(process.execPath, [prismaCli, ...args], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: resolvedDatabaseUrl() },
});

process.exit(result.status ?? 1);
