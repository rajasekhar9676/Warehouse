import { NextResponse } from "next/server";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { stockOutCommitSchema } from "@/lib/validators";
import { commitStockOutBatch } from "@/lib/inventory-service";

export async function POST(req: Request) {
  try {
    const ctx = await requireApiTenantContext("stock:out");
    const body = await req.json();
    const parsed = stockOutCommitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid stock-out payload" },
        { status: 400 }
      );
    }

    const result = await commitStockOutBatch({
      businessId: ctx.businessId,
      userId: ctx.user.id,
      warehouseId: parsed.data.warehouseId,
      dispatchId: parsed.data.dispatchId,
      destination: parsed.data.destination,
      notes: parsed.data.notes,
      items: parsed.data.items,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Stock-out failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
