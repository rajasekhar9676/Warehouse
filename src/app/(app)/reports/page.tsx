import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { ReportsClient, type ReportsPayload } from "@/components/reports/reports-client";

export default async function ReportsPage() {
  const ctx = await requireTenantContext("reports:view");
  const businessId = ctx.businessId;
  const tz = ctx.business.timezone;

  const [availableBoxes, damagedBoxes, products, warehouses, allMovements] = await Promise.all([
    prisma.inventoryBox.findMany({
      where: { businessId, status: "AVAILABLE" },
      include: {
        product: { select: { name: true, sku: true } },
        warehouse: { select: { name: true } },
        storageLocation: { select: { code: true } },
      },
      orderBy: [{ product: { name: "asc" } }, { boxNumber: "asc" }],
      take: 300,
    }),
    prisma.inventoryBox.findMany({
      where: { businessId, status: "DAMAGED" },
      include: {
        product: { select: { name: true, sku: true } },
        warehouse: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 200,
    }),
    prisma.product.findMany({
      where: { businessId },
      include: {
        boxes: { where: { status: "AVAILABLE" }, select: { quantity: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.warehouse.findMany({
      where: { businessId },
      include: { boxes: { select: { status: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.stockMovement.findMany({
      where: { businessId },
      include: {
        box: { select: { boxNumber: true } },
        product: { select: { name: true, sku: true, unitOfMeasurement: true } },
        warehouse: { select: { name: true } },
        performedBy: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 1000,
    }),
  ]);

  const employeeMap = new Map<
    string,
    { userId: string; name: string; email: string; stockIn: number; stockOut: number; total: number }
  >();
  const dayMap = new Map<string, { day: string; stockIn: number; stockOut: number; total: number }>();
  const monthMap = new Map<
    string,
    { month: string; stockIn: number; stockOut: number; total: number }
  >();

  const dayFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const monthFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
  });

  for (const m of allMovements) {
    const emp = employeeMap.get(m.performedById) || {
      userId: m.performedById,
      name: m.performedBy.name,
      email: m.performedBy.email,
      stockIn: 0,
      stockOut: 0,
      total: 0,
    };
    emp.total += 1;
    if (m.movementType === "STOCK_IN") emp.stockIn += 1;
    if (m.movementType === "STOCK_OUT") emp.stockOut += 1;
    employeeMap.set(m.performedById, emp);

    const dKey = dayFmt.format(m.createdAt);
    const dEntry = dayMap.get(dKey) || { day: dKey, stockIn: 0, stockOut: 0, total: 0 };
    dEntry.total += 1;
    if (m.movementType === "STOCK_IN") dEntry.stockIn += 1;
    if (m.movementType === "STOCK_OUT") dEntry.stockOut += 1;
    dayMap.set(dKey, dEntry);

    const mKey = monthFmt.format(m.createdAt);
    const mEntry = monthMap.get(mKey) || { month: mKey, stockIn: 0, stockOut: 0, total: 0 };
    mEntry.total += 1;
    if (m.movementType === "STOCK_IN") mEntry.stockIn += 1;
    if (m.movementType === "STOCK_OUT") mEntry.stockOut += 1;
    monthMap.set(mKey, mEntry);
  }

  const payload: ReportsPayload = {
    timezone: tz,
    canExport: hasPermission(ctx.role, "reports:export"),
    currentStock: availableBoxes.map((b) => ({
      id: b.id,
      boxNumber: b.boxNumber,
      productName: b.product.name,
      sku: b.product.sku,
      quantity: b.quantity.toString(),
      unit: b.unitOfMeasurement,
      warehouseName: b.warehouse.name,
      locationCode: b.storageLocation?.code ?? null,
      receivedAt: b.receivedAt?.toISOString() ?? null,
    })),
    stockInHistory: allMovements
      .filter((m) => m.movementType === "STOCK_IN")
      .slice(0, 100)
      .map((m) => ({
        id: m.id,
        createdAt: m.createdAt.toISOString(),
        boxNumber: m.box.boxNumber,
        productName: m.product.name,
        sku: m.product.sku,
        quantity: m.quantity.toString(),
        unit: m.product.unitOfMeasurement,
        warehouseName: m.warehouse.name,
        userName: m.performedBy.name,
        referenceNumber: m.referenceNumber,
      })),
    stockOutHistory: allMovements
      .filter((m) => m.movementType === "STOCK_OUT")
      .slice(0, 100)
      .map((m) => ({
        id: m.id,
        createdAt: m.createdAt.toISOString(),
        boxNumber: m.box.boxNumber,
        productName: m.product.name,
        sku: m.product.sku,
        quantity: m.quantity.toString(),
        unit: m.product.unitOfMeasurement,
        warehouseName: m.warehouse.name,
        userName: m.performedBy.name,
        referenceNumber: m.referenceNumber,
      })),
    productStock: products.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      unit: p.unitOfMeasurement,
      availableBoxes: p.boxes.length,
      availableQty: p.boxes.reduce((sum, b) => sum + Number(b.quantity), 0),
      lowStockThreshold: p.lowStockThreshold,
    })),
    warehouseStock: warehouses.map((w) => ({
      id: w.id,
      name: w.name,
      code: w.code,
      available: w.boxes.filter((b) => b.status === "AVAILABLE").length,
      dispatched: w.boxes.filter((b) => b.status === "DISPATCHED").length,
      damaged: w.boxes.filter((b) => b.status === "DAMAGED").length,
      pending: w.boxes.filter((b) => b.status === "CREATED").length,
    })),
    damagedStock: damagedBoxes.map((b) => ({
      id: b.id,
      boxNumber: b.boxNumber,
      productName: b.product.name,
      sku: b.product.sku,
      quantity: b.quantity.toString(),
      unit: b.unitOfMeasurement,
      warehouseName: b.warehouse.name,
      status: b.status,
      updatedAt: b.updatedAt.toISOString(),
    })),
    employeeSummary: Array.from(employeeMap.values()),
    dailySummary: Array.from(dayMap.values()).slice(0, 30),
    monthlySummary: Array.from(monthMap.values()).slice(0, 12),
  };

  return <ReportsClient data={payload} />;
}
