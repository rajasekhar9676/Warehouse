import { NextResponse } from "next/server";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { stockInCommitSchema } from "@/lib/validators";
import { commitStockInBatch } from "@/lib/inventory-service";

export async function POST(req: Request) {
  try {
    const ctx = await requireApiTenantContext("stock:in");
    const body = await req.json();
    const parsed = stockInCommitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid stock-in payload" },
        { status: 400 }
      );
    }

    const result = await commitStockInBatch({
      businessId: ctx.businessId,
      userId: ctx.user.id,
      warehouseId: parsed.data.warehouseId,
      receiptId: parsed.data.receiptId,
      storageLocationId: parsed.data.storageLocationId,
      completeReceipt: parsed.data.completeReceipt,
      notes: parsed.data.notes,
      items: parsed.data.items,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Stock-in failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
