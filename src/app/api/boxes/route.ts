import { NextResponse } from "next/server";
import type { BoxStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { generateBoxesSchema } from "@/lib/validators";
import { generateBoxBatch } from "@/lib/inventory-service";

export async function GET(req: Request) {
  try {
    const ctx = await requireApiTenantContext("inventory:view");
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") as BoxStatus | null;
    const warehouseId = searchParams.get("warehouseId") || undefined;
    const productId = searchParams.get("productId") || undefined;
    const q = searchParams.get("q")?.trim() || "";

    const boxes = await prisma.inventoryBox.findMany({
      where: {
        businessId: ctx.businessId,
        ...(status ? { status } : {}),
        ...(warehouseId ? { warehouseId } : {}),
        ...(productId ? { productId } : {}),
        ...(q
          ? {
              OR: [
                { boxNumber: { contains: q.toUpperCase() } },
                { product: { name: { contains: q } } },
                { product: { sku: { contains: q.toUpperCase() } } },
              ],
            }
          : {}),
      },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        warehouse: { select: { id: true, name: true, code: true } },
        storageLocation: { select: { id: true, code: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 250,
    });

    return NextResponse.json({ boxes });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load inventory boxes" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireApiTenantContext("qr:generate");
    const body = await req.json();
    const parsed = generateBoxesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid batch parameters" },
        { status: 400 }
      );
    }

    const boxes = await generateBoxBatch({
      businessId: ctx.businessId,
      userId: ctx.user.id,
      productId: parsed.data.productId,
      warehouseId: parsed.data.warehouseId,
      storageLocationId: parsed.data.storageLocationId || null,
      quantityPerBox: parsed.data.quantityPerBox,
      boxCount: parsed.data.boxCount,
    });

    return NextResponse.json({ boxes }, { status: 201 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Failed to generate QR boxes";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
