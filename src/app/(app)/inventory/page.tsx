import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { InventoryClient } from "@/components/inventory/inventory-client";

export default async function InventoryPage() {
  const ctx = await requireTenantContext("inventory:view");

  const [boxes, warehouses, locations] = await Promise.all([
    prisma.inventoryBox.findMany({
      where: { businessId: ctx.businessId },
      include: {
        product: { select: { id: true, name: true, sku: true } },
        warehouse: { select: { id: true, name: true } },
        storageLocation: { select: { id: true, code: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 300,
    }),
    prisma.warehouse.findMany({
      where: { businessId: ctx.businessId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.storageLocation.findMany({
      where: { businessId: ctx.businessId },
      select: { id: true, warehouseId: true, code: true },
      orderBy: { code: "asc" },
    }),
  ]);

  return (
    <InventoryClient
      initialBoxes={boxes.map((b) => ({
        id: b.id,
        boxNumber: b.boxNumber,
        quantity: b.quantity.toString(),
        unitOfMeasurement: b.unitOfMeasurement,
        status: b.status,
        warehouseId: b.warehouseId,
        warehouseName: b.warehouse.name,
        storageLocationId: b.storageLocation?.id ?? null,
        storageLocationCode: b.storageLocation?.code ?? null,
        productId: b.product.id,
        productName: b.product.name,
        sku: b.product.sku,
        updatedAt: b.updatedAt.toISOString(),
      }))}
      warehouses={warehouses}
      locations={locations}
      timezone={ctx.business.timezone}
      canDamage={hasPermission(ctx.role, "stock:damage")}
      canAdjust={hasPermission(ctx.role, "stock:adjust")}
      canTransfer={hasPermission(ctx.role, "stock:transfer")}
    />
  );
}
