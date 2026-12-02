import { NextResponse } from "next/server";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { boxActionSchema } from "@/lib/validators";
import { performBoxOperation } from "@/lib/inventory-service";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiTenantContext("inventory:view");
    const { id } = await params;

    const body = await req.json();
    const parsed = boxActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid box action" },
        { status: 400 }
      );
    }

    const result = await performBoxOperation({
      businessId: ctx.businessId,
      userId: ctx.user.id,
      role: ctx.role,
      boxId: id,
      action: parsed.data.action,
      storageLocationId: parsed.data.storageLocationId,
      newQuantity: parsed.data.newQuantity,
      notes: parsed.data.notes,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Box operation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
