import { NextResponse } from "next/server";
import { getAdminEntity } from "@/lib/admin/entities";
import { guardAdminApi } from "@/lib/auth/admin-guard";

type Ctx = { params: Promise<{ entity: string; id: string }> };

/**
 * Generic Orchard-style item endpoint:
 *   PATCH  /api/admin/{entity}/{id} — partial update (fields validated per entity)
 *   DELETE /api/admin/{entity}/{id} — permanent delete
 * ADMIN ROLE REQUIRED for every mutation.
 */
export async function PATCH(request: Request, ctx: Ctx) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { entity, id } = await ctx.params;
  const config = getAdminEntity(entity);

  if (!config) {
    return NextResponse.json({ error: "Unknown entity" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = config.update.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const updated = await config.delegate.update({
      where: { id },
      data: parsed.data,
    });
    return NextResponse.json(updated);
  } catch (error) {
    console.error(`[admin] update "${entity}/${id}" failed`, error);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const { entity, id } = await ctx.params;
  const config = getAdminEntity(entity);

  if (!config) {
    return NextResponse.json({ error: "Unknown entity" }, { status: 404 });
  }

  try {
    await config.delegate.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(`[admin] delete "${entity}/${id}" failed`, error);
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
