import { NextResponse } from "next/server";
import { getAdminEntity } from "@/lib/admin/entities";
import { guardAdminApi } from "@/lib/auth/admin-guard";

/**
 * Generic Orchard-style collection endpoint: POST /api/admin/{entity}
 * Creates a new content item. Entities and payloads are whitelisted in
 * src/lib/admin/entities.ts. ADMIN ROLE REQUIRED.
 */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ entity: string }> }
) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { entity } = await ctx.params;
  const config = getAdminEntity(entity);

  if (!config || !config.create) {
    return NextResponse.json({ error: "Unknown entity" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = config.create.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const created = await config.handlers.create(
      parsed.data as Record<string, unknown>
    );
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error(`[admin] create "${entity}" failed`, error);
    return NextResponse.json(
      { error: "Create failed (duplicate slug?)" },
      { status: 500 }
    );
  }
}
