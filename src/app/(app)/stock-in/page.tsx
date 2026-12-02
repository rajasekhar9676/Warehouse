import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { StockInClient } from "@/components/stock/stock-in-client";

export default async function StockInPage() {
  const ctx = await requireTenantContext("stock:in");

  const [warehouses, pendingReceipts] = await Promise.all([
    prisma.warehouse.findMany({
      where: { businessId: ctx.businessId, status: "ACTIVE" },
      include: {
        storageLocations: { select: { id: true, code: true }, orderBy: { code: "asc" } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.stockReceipt.findMany({
      where: { businessId: ctx.businessId, status: "PENDING" },
      select: {
        id: true,
        referenceNumber: true,
        warehouseId: true,
        supplierName: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <StockInClient
      warehouses={warehouses.map((w) => ({
        id: w.id,
        name: w.name,
        storageLocations: w.storageLocations,
      }))}
      initialReceipts={pendingReceipts}
    />
  );
}
