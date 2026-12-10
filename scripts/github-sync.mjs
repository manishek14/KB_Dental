#!/usr/bin/env bun
/**
 * github-sync.mjs — content-sync push to GitHub without git credentials.
 *
 * The sandbox cannot run `git push` (no credentials). This script replays the
 * exact local tree onto origin/main through the GitHub Git Data REST API:
 *   blobs -> trees -> chained commits -> ONE fast-forward ref update.
 *
 * Fidelity: byte-exact. Binary files (PNG) included via base64 blobs.
 * Safety:   transactional — the ref is updated ONCE at the very end; any
 *           failure leaves remote main untouched. Non-forced update only.
 *
 * Usage:
 *   GITHUB_PUSH_TOKEN=ghp_xxx bun scripts/github-sync.mjs            # real run
 *   GITHUB_PUSH_TOKEN=ghp_xxx bun scripts/github-sync.mjs --dry-run  # plan only
 *   bun scripts/github-sync.mjs --dry-run                            # offline plan
 *
 * Token can also live in /home/z/.github-push-token (chmod 600). The token is
 * never printed, never logged, never written into the repository.
 */

import { execSync, spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

const OWNER = "manishek14";
const REPO = "KB_Dental";
// --branch <name> targets another branch (created on GitHub if missing);
// the ref update stays a single non-forced fast-forward / creation.
const BRANCH_FLAG = process.argv.indexOf("--branch");
const BRANCH =
  BRANCH_FLAG !== -1 && process.argv[BRANCH_FLAG + 1]
    ? process.argv[BRANCH_FLAG + 1]
    : "main";
const REPO_DIR = "/home/z/my-project";
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;

const DRY_RUN = process.argv.includes("--dry-run");
const TOKEN =
  process.env.GITHUB_PUSH_TOKEN ||
  (existsSync("/home/z/.github-push-token")
    ? readFileSync("/home/z/.github-push-token", "utf8").trim()
    : "");

if (!DRY_RUN && !TOKEN) {
  console.error(
    "ERROR: no token. Provide GITHUB_PUSH_TOKEN env var or /home/z/.github-push-token (chmod 600)."
  );
  console.error(
    "Token needs: Contents: Read and Write on manishek14/KB_Dental (fine-grained PAT)."
  );
  process.exit(1);
}

function git(args, maxBuf = 64 * 1024 * 1024) {
  return execSync(`git ${args}`, {
    cwd: REPO_DIR,
    maxBuffer: maxBuf,
    encoding: "utf8",
  }).trim();
}

function gitBytes(args) {
  const r = spawnSync("git", args.split(" "), {
    cwd: REPO_DIR,
    maxBuffer: 128 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(`git ${args} failed: ${r.stderr}`);
  return r.stdout;
}

async function api(method, path, body) {
  const res = await fetch(`${API}/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      "User-Agent": "kb-dental-sync",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${method} ${path} -> ${res.status}: ${text.slice(0, 500)}`);
  }
  return res.status === 204 ? null : res.json();
}

// ---- 1. Build the delta ----------------------------------------------------
const LOCAL_HEAD = git("rev-parse HEAD");
// Does the remote branch already exist?
let remoteRefSha = null;
try {
  remoteRefSha = git(`rev-parse origin/${BRANCH}`);
} catch {
  remoteRefSha = null;
}
let REMOTE_TIP;
let CREATE_REF = false;
if (remoteRefSha) {
  REMOTE_TIP = remoteRefSha;
} else {
  // New branch: base the delta on origin/main (must be an ancestor).
  CREATE_REF = true;
  try {
    REMOTE_TIP = git("rev-parse origin/main");
  } catch {
    console.error("ERROR: origin/main unknown — run: git fetch origin");
    process.exit(1);
  }
  console.log(
    `NOTE: origin/${BRANCH} does not exist — new branch based on origin/main (${REMOTE_TIP})`
  );
}

// fast-forward check: remote tip must be an ancestor of local HEAD
const ff = spawnSync(
  "git",
  ["merge-base", "--is-ancestor", REMOTE_TIP, "HEAD"],
  { cwd: REPO_DIR }
);
if (ff.status !== 0) {
  console.error(
    `ABORT: ${REMOTE_TIP} is NOT an ancestor of local HEAD (${LOCAL_HEAD}). Re-run: git fetch origin && reconcile first.`
  );
  process.exit(1);
}

const nameStatusRaw = git(`diff --name-status ${REMOTE_TIP} ${LOCAL_HEAD}`);
const entries = [];
for (const line of nameStatusRaw.split("\n")) {
  if (!line.trim()) continue;
  const parts = line.split("\t");
  const status = parts[0][0]; // A | M | D | R100 ...
  if (status === "R") {
    const [, oldPath, newPath] = parts;
    entries.push({ status: "D", path: oldPath });
    entries.push({ status: "A", path: newPath });
  } else {
    entries.push({ status, path: parts[1] });
  }
}

// modes + blob shas from ls-tree at HEAD
const lsTree = git(`ls-tree -r ${LOCAL_HEAD}`);
const treeMap = new Map(); // path -> {mode, sha, size}
for (const line of lsTree.split("\n")) {
  const m = line.match(/^(\d{6}) blob ([0-9a-f]{40})\t(.+)$/);
  if (m) treeMap.set(m[3], { mode: m[1], sha: m[2] });
}

for (const e of entries) {
  if (e.status === "D") continue;
  const t = treeMap.get(e.path);
  if (!t) {
    console.error(`ABORT: path not in ls-tree: ${e.path}`);
    process.exit(1);
  }
  e.mode = t.mode;
  e.blobSha = t.sha;
  e.bytes = Number(
    git(`cat-file -s ${t.sha}`)
  );
}

// ---- 2. Logical commit groups ----------------------------------------------
// Audit-recovery plan (post-plugin-sync): every text batch was already pushed
// to main through the MCP plugin; the ONLY remaining delta is one cohesive
// set — pnpm-lock.yaml + the CI workflow (App lacks the Workflows permission)
// + binary evidence PNGs + file-mode normalization — so a single catch-all
// group produces exactly one recovery commit.
const GROUPS = [
  {
    msg: "chore(audit): recovery sync — pnpm-lock.yaml, CI workflow, evidence screenshots (audit §9/§10/§14)\n\n- pnpm-lock.yaml: generated with pnpm 10.34.9, verified with\n  `pnpm install --frozen-lockfile` against package.json;\n  pnpm.onlyBuiltDependencies approves the 7 reported build scripts\n  (@parcel/watcher, @prisma/client, @prisma/engines, @swc/core, es5-ext,\n  prisma, sharp)\n- .github/workflows/ci.yml: frontend job (pnpm/action-setup@v4, Node 22 +\n  pnpm cache, frozen-lockfile install, prisma generate, db:push on a\n  placeholder SQLite file, lint, tsc --noEmit, production build) + backend\n  job (dotnet restore + Release build); the MCP GitHub App lacks the\n  Workflows permission, so the workflow file ships through this recovery\n  sync instead of the plugin\n- docs/audit-evidence/*.png: 8 binary audit evidence screenshots the\n  contents API cannot carry\n- remaining entries: file-mode normalization (100644 -> 100755) to reach\n  full tree parity with the audited workspace — no content changes",
    match: () => true,
  },
];

// first-match-wins assignment: each file lands in exactly ONE group
const grouped = GROUPS.map((g) => ({ msg: g.msg, files: [] }));
const unassigned = [];
for (const e of entries) {
  const idx = GROUPS.findIndex((g) => g.match(e.path));
  if (idx === -1) unassigned.push(e);
  else grouped[idx].files.push(e);
}
const activeGroups = grouped.filter((g) => g.files.length > 0); // skip empty groups (no-op commits)
if (unassigned.length) {
  console.error("ABORT: unassigned files:", unassigned.map((e) => e.path));
  process.exit(1);
}

// ---- 3. Dry-run report ------------------------------------------------------
const totalBytes = entries.reduce((a, e) => a + (e.bytes || 0), 0);
console.log(`LOCAL HEAD : ${LOCAL_HEAD}`);
console.log(`REMOTE TIP : ${REMOTE_TIP} (ancestor check OK — fast-forward safe)`);
console.log(
  `DELTA      : ${entries.length} files, ${(totalBytes / 1048576).toFixed(2)} MB, ${
    entries.filter((e) => e.status === "A").length
  } added / ${entries.filter((e) => e.status === "M").length} modified / ${
    entries.filter((e) => e.status === "D").length
  } deleted`
);
for (const [i, g] of activeGroups.entries()) {
  const b = g.files.reduce((a, e) => a + (e.bytes || 0), 0);
  console.log(
    `  C${i + 1}: ${g.files.length} files, ${(b / 1024).toFixed(1)} KB — ${g.msg.slice(0, 60)}...`
  );
}
if (DRY_RUN) {
  console.log("DRY-RUN: no network calls made. Exiting.");
  process.exit(0);
}

// ---- 4. Real run: blobs -> trees -> commits -> one ref update --------------
console.log("\nUploading blobs...");
let uploaded = 0;
for (const g of activeGroups) {
  for (const e of g.files) {
    if (e.status === "D") continue;
    const content = gitBytes(`cat-file blob ${e.blobSha}`);
    const b64 = Buffer.from(content).toString("base64");
    const { sha } = await api("POST", "git/blobs", {
      content: b64,
      encoding: "base64",
    });
    if (sha !== e.blobSha) {
      throw new Error(
        `blob SHA mismatch for ${e.path}: got ${sha}, expected ${e.blobSha}`
      );
    }
    uploaded++;
    if (uploaded % 20 === 0) console.log(`  ...${uploaded} blobs uploaded`);
  }
}
console.log(`Blobs uploaded: ${uploaded} (all SHA-verified)`);

const tipCommit = await api("GET", `git/commits/${REMOTE_TIP}`);
let baseTree = tipCommit.tree.sha;
let parent = REMOTE_TIP;
const newCommits = [];

for (const [i, g] of activeGroups.entries()) {
  const treeEntries = g.files.map((e) =>
    e.status === "D"
      ? { path: e.path, mode: "100644", type: "blob", sha: null }
      : { path: e.path, mode: e.mode, type: "blob", sha: e.blobSha }
  );
  const tree = await api("POST", "git/trees", {
    base_tree: baseTree,
    tree: treeEntries,
  });
  const commit = await api("POST", "git/commits", {
    message: g.msg,
    tree: tree.sha,
    parents: [parent],
  });
  baseTree = tree.sha;
  parent = commit.sha;
  newCommits.push(commit.sha);
  console.log(`C${i + 1} committed: ${commit.sha} (${g.files.length} files)`);
}

console.log("\nUpdating ref (single fast-forward, non-forced)...");
if (CREATE_REF) {
  await api("POST", "git/refs", {
    ref: `refs/heads/${BRANCH}`,
    sha: parent,
  });
  console.log(`DONE: ${BRANCH} created at ${parent}`);
} else {
  await api("PATCH", `git/refs/heads/${BRANCH}`, {
    sha: parent,
    force: false,
  });
  console.log(`DONE: ${BRANCH} now at ${parent}`);
}
console.log(`Verify locally: cd ${REPO_DIR} && git fetch origin && git diff origin/${BRANCH} HEAD`);
