import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { ProductsClient } from "@/components/products/products-client";

export default async function ProductsPage() {
  const ctx = await requireTenantContext("products:view");

  const [products, categories, warehouses] = await Promise.all([
    prisma.product.findMany({
      where: { businessId: ctx.businessId },
      include: {
        category: { select: { id: true, name: true } },
        defaultWarehouse: { select: { id: true, name: true } },
        _count: { select: { boxes: { where: { status: "AVAILABLE" } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.category.findMany({
      where: { businessId: ctx.businessId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.warehouse.findMany({
      where: { businessId: ctx.businessId, status: "ACTIVE" },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const rows = products.map((p) => ({
    id: p.id,
    name: p.name,
    sku: p.sku,
    description: p.description,
    unitOfMeasurement: p.unitOfMeasurement,
    lowStockThreshold: p.lowStockThreshold,
    isActive: p.isActive,
    categoryId: p.categoryId,
    defaultWarehouseId: p.defaultWarehouseId,
    category: p.category,
    defaultWarehouse: p.defaultWarehouse,
    availableBoxes: p._count.boxes,
  }));

  return (
    <ProductsClient
      initialProducts={rows}
      categories={categories}
      warehouses={warehouses}
      canEdit={hasPermission(ctx.role, "products:write")}
    />
  );
}
