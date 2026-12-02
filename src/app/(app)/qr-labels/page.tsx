import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { QrLabelsClient } from "@/components/qr/qr-labels-client";

export default async function QrLabelsPage({
  searchParams,
}: {
  searchParams: Promise<{ productId?: string }>;
}) {
  const ctx = await requireTenantContext("qr:generate");
  const sp = await searchParams;

  const [products, warehouses, recentBoxes] = await Promise.all([
    prisma.product.findMany({
      where: { businessId: ctx.businessId, isActive: true },
      select: {
        id: true,
        name: true,
        sku: true,
        unitOfMeasurement: true,
        defaultWarehouseId: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.warehouse.findMany({
      where: { businessId: ctx.businessId, status: "ACTIVE" },
      include: {
        storageLocations: { select: { id: true, code: true }, orderBy: { code: "asc" } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.inventoryBox.findMany({
      where: { businessId: ctx.businessId },
      include: {
        product: { select: { name: true, sku: true } },
        warehouse: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 18,
    }),
  ]);

  return (
    <QrLabelsClient
      products={products}
      warehouses={warehouses.map((w) => ({
        id: w.id,
        name: w.name,
        storageLocations: w.storageLocations,
      }))}
      recentBoxes={recentBoxes.map((b) => ({
        id: b.id,
        boxNumber: b.boxNumber,
        qrToken: b.qrToken,
        quantity: b.quantity.toString(),
        unitOfMeasurement: b.unitOfMeasurement,
        status: b.status,
        productName: b.product.name,
        sku: b.product.sku,
        warehouseName: b.warehouse.name,
      }))}
      initialProductId={sp.productId}
    />
  );
}
