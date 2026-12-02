import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { buildCsv, formatDateTime, formatQuantity } from "@/lib/utils";

export async function GET(req: Request) {
  try {
    const ctx = await requireApiTenantContext("reports:export");
    const { searchParams } = new URL(req.url);
    const report = searchParams.get("report") || "current-stock";

    let csv = "";

    if (report === "current-stock") {
      const boxes = await prisma.inventoryBox.findMany({
        where: { businessId: ctx.businessId, status: "AVAILABLE" },
        include: {
          product: { select: { name: true, sku: true } },
          warehouse: { select: { name: true } },
          storageLocation: { select: { code: true } },
        },
        orderBy: [{ product: { name: "asc" } }, { boxNumber: "asc" }],
      });
      csv = buildCsv(
        ["Box Number", "Product", "SKU", "Quantity", "Unit", "Warehouse", "Location", "Received At"],
        boxes.map((b) => [
          b.boxNumber,
          b.product.name,
          b.product.sku,
          formatQuantity(b.quantity),
          b.unitOfMeasurement,
          b.warehouse.name,
          b.storageLocation?.code || "",
          formatDateTime(b.receivedAt, ctx.business.timezone),
        ])
      );
    } else if (report === "damaged-stock") {
      const boxes = await prisma.inventoryBox.findMany({
        where: { businessId: ctx.businessId, status: "DAMAGED" },
        include: {
          product: { select: { name: true, sku: true } },
          warehouse: { select: { name: true } },
        },
        orderBy: { updatedAt: "desc" },
      });
      csv = buildCsv(
        ["Box Number", "Product", "SKU", "Quantity", "Unit", "Warehouse", "Updated At"],
        boxes.map((b) => [
          b.boxNumber,
          b.product.name,
          b.product.sku,
          formatQuantity(b.quantity),
          b.unitOfMeasurement,
          b.warehouse.name,
          formatDateTime(b.updatedAt, ctx.business.timezone),
        ])
      );
    } else if (report === "product-stock") {
      const products = await prisma.product.findMany({
        where: { businessId: ctx.businessId },
        include: {
          boxes: {
            where: { status: "AVAILABLE" },
            select: { quantity: true },
          },
        },
        orderBy: { name: "asc" },
      });
      csv = buildCsv(
        ["Product", "SKU", "Available Boxes", "Available Quantity", "Unit", "Low Stock Threshold"],
        products.map((p) => [
          p.name,
          p.sku,
          p.boxes.length,
          formatQuantity(p.boxes.reduce((sum, b) => sum + Number(b.quantity), 0)),
          p.unitOfMeasurement,
          p.lowStockThreshold,
        ])
      );
    } else if (report === "warehouse-stock") {
      const warehouses = await prisma.warehouse.findMany({
        where: { businessId: ctx.businessId },
        include: {
          boxes: { select: { status: true, quantity: true } },
        },
        orderBy: { name: "asc" },
      });
      csv = buildCsv(
        ["Warehouse", "Code", "Available Boxes", "Dispatched Boxes", "Damaged Boxes", "Pending Boxes"],
        warehouses.map((w) => [
          w.name,
          w.code,
          w.boxes.filter((b) => b.status === "AVAILABLE").length,
          w.boxes.filter((b) => b.status === "DISPATCHED").length,
          w.boxes.filter((b) => b.status === "DAMAGED").length,
          w.boxes.filter((b) => b.status === "CREATED").length,
        ])
      );
    } else if (report === "stock-in" || report === "stock-out") {
      const movementType = report === "stock-in" ? "STOCK_IN" : "STOCK_OUT";
      const movements = await prisma.stockMovement.findMany({
        where: { businessId: ctx.businessId, movementType },
        include: {
          box: { select: { boxNumber: true } },
          product: { select: { name: true, sku: true, unitOfMeasurement: true } },
          warehouse: { select: { name: true } },
          performedBy: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 3000,
      });
      csv = buildCsv(
        ["Timestamp", "Box", "Product", "SKU", "Qty", "Unit", "Warehouse", "Reference", "User"],
        movements.map((m) => [
          formatDateTime(m.createdAt, ctx.business.timezone),
          m.box.boxNumber,
          m.product.name,
          m.product.sku,
          formatQuantity(m.quantity),
          m.product.unitOfMeasurement,
          m.warehouse.name,
          m.referenceNumber || "",
          m.performedBy.name,
        ])
      );
    } else {
      const movements = await prisma.stockMovement.findMany({
        where: { businessId: ctx.businessId },
        include: { performedBy: { select: { name: true, email: true } } },
      });
      const byEmployee = new Map<string, { name: string; email: string; inCount: number; outCount: number; total: number }>();
      for (const m of movements) {
        const entry = byEmployee.get(m.performedById) || {
          name: m.performedBy.name,
          email: m.performedBy.email,
          inCount: 0,
          outCount: 0,
          total: 0,
        };
        entry.total++;
        if (m.movementType === "STOCK_IN") entry.inCount++;
        if (m.movementType === "STOCK_OUT") entry.outCount++;
        byEmployee.set(m.performedById, entry);
      }
      csv = buildCsv(
        ["Employee", "Email", "Stock In Count", "Stock Out Count", "Total Movements"],
        Array.from(byEmployee.values()).map((e) => [e.name, e.email, e.inCount, e.outCount, e.total])
      );
    }

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="stockflow-${report}-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      },
    });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Report export failed" }, { status: 500 });
  }
}
