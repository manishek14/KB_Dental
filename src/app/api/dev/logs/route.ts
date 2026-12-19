import { NextRequest, NextResponse } from "next/server";
import {
  clearDevLogs,
  getDevLogs,
  isCaptureEnabled,
  isDevPhase,
  isViewerEnvUnlocked,
  pushDevLog,
  type DevLogLevel,
  type DevLogSource,
} from "@/lib/dev/log-store";
import { requireAdminUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const VALID_LEVELS: readonly DevLogLevel[] = ["error", "warning", "info"];
const VALID_SOURCES: readonly DevLogSource[] = ["backend", "frontend"];

/**
 * Dev log collector API (bounded in-memory ring buffer, 500 entries max).
 *
 * GET    /api/dev/logs?levels=error,warning&sources=backend&q=...&limit=200
 * POST   /api/dev/logs  { level, source, message, stack? }   (frontend capture)
 * DELETE /api/dev/logs  (clear buffer)
 *
 * Access policy (owner-safe, never a wide-open public dump):
 *   - DISABLE_DEV_LOGGING=1 hard-disables everything (404).
 *   - Reading/clearing: open in development; on production only for an
 *     authenticated admin session, or when ENABLE_DEV_LOGGING=1 is set on
 *     the host. Anonymous callers get the same 404 (no route leakage).
 *   - Capture (POST) stays open so anonymous visitors' frontend errors are
 *     still collected into the private bounded buffer.
 */
function captureEnabled(): boolean {
  return isCaptureEnabled();
}

async function viewerAccess(): Promise<boolean> {
  if (process.env.DISABLE_DEV_LOGGING === "1") return false;
  if (isDevPhase()) return true;
  if (isViewerEnvUnlocked()) return true;
  return (await requireAdminUser()) !== null;
}

function notFound(): NextResponse {
  return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
}

export async function GET(request: NextRequest) {
  if (!(await viewerAccess())) return notFound();

  const sp = request.nextUrl.searchParams;
  const levels = (sp.get("levels") ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v): v is DevLogLevel =>
      (VALID_LEVELS as readonly string[]).includes(v)
    );
  const sources = (sp.get("sources") ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v): v is DevLogSource =>
      (VALID_SOURCES as readonly string[]).includes(v)
    );
  const q = sp.get("q") ?? undefined;
  const limitRaw = Number(sp.get("limit"));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : undefined;

  const logs = getDevLogs({ levels, sources, q, limit });
  return NextResponse.json({
    ok: true,
    count: logs.length,
    logs,
  });
}

interface PostBody {
  level?: unknown;
  source?: unknown;
  message?: unknown;
  stack?: unknown;
}

export async function POST(request: NextRequest) {
  if (!captureEnabled()) return notFound();

  const body = (await request.json().catch(() => null)) as PostBody | null;
  if (!body) {
    return NextResponse.json(
      { ok: false, error: "invalid_body" },
      { status: 400 }
    );
  }

  const level =
    typeof body.level === "string" &&
    (VALID_LEVELS as readonly string[]).includes(body.level)
      ? (body.level as DevLogLevel)
      : null;
  const source =
    typeof body.source === "string" &&
    (VALID_SOURCES as readonly string[]).includes(body.source)
      ? (body.source as DevLogSource)
      : null;
  const message =
    typeof body.message === "string" ? body.message.slice(0, 2000) : "";
  const stack = typeof body.stack === "string" ? body.stack.slice(0, 4000) : undefined;

  if (!level || !source || !message) {
    return NextResponse.json(
      { ok: false, error: "invalid_payload" },
      { status: 400 }
    );
  }

  const entry = pushDevLog({ level, source, message, stack });
  return NextResponse.json({ ok: true, id: entry?.id ?? null });
}

export async function DELETE() {
  if (!(await viewerAccess())) return notFound();
  const removed = clearDevLogs();
  return NextResponse.json({ ok: true, removed });
}
