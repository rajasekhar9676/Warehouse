import { NextResponse } from "next/server";
import type { MovementType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { buildCsv, formatDateTime, formatQuantity } from "@/lib/utils";

export async function GET(req: Request) {
  try {
    const ctx = await requireApiTenantContext("reports:export");
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") as MovementType | null;
    const warehouseId = searchParams.get("warehouseId") || undefined;
    const productId = searchParams.get("productId") || undefined;
    const userId = searchParams.get("userId") || undefined;
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const q = searchParams.get("q")?.trim() || "";

    const movements = await prisma.stockMovement.findMany({
      where: {
        businessId: ctx.businessId,
        ...(type ? { movementType: type } : {}),
        ...(warehouseId ? { warehouseId } : {}),
        ...(productId ? { productId } : {}),
        ...(userId ? { performedById: userId } : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
                ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { box: { boxNumber: { contains: q.toUpperCase() } } },
                { product: { sku: { contains: q.toUpperCase() } } },
                { product: { name: { contains: q } } },
                { referenceNumber: { contains: q.toUpperCase() } },
              ],
            }
          : {}),
      },
      include: {
        box: { select: { boxNumber: true } },
        product: { select: { name: true, sku: true, unitOfMeasurement: true } },
        warehouse: { select: { name: true } },
        storageLocation: { select: { code: true } },
        performedBy: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });

    const csv = buildCsv(
      [
        "Movement ID",
        "Timestamp",
        "Box Number",
        "Product",
        "SKU",
        "Movement Type",
        "Previous Status",
        "New Status",
        "Quantity",
        "Unit",
        "Warehouse",
        "Storage Location",
        "Reference Number",
        "Performed By",
        "Notes",
      ],
      movements.map((m) => [
        m.id,
        formatDateTime(m.createdAt, ctx.business.timezone),
        m.box.boxNumber,
        m.product.name,
        m.product.sku,
        m.movementType,
        m.previousStatus,
        m.newStatus,
        formatQuantity(m.quantity),
        m.product.unitOfMeasurement,
        m.warehouse.name,
        m.storageLocation?.code || "",
        m.referenceNumber || "",
        m.performedBy.name,
        m.notes || "",
      ])
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="stockflow-movements-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      },
    });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to export movements" }, { status: 500 });
  }
}
