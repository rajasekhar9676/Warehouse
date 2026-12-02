import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { productSchema } from "@/lib/validators";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiTenantContext("products:view");
    const { id } = await params;

    const product = await prisma.product.findFirst({
      where: { id, businessId: ctx.businessId },
      include: {
        category: true,
        defaultWarehouse: true,
        boxes: {
          include: {
            warehouse: { select: { id: true, name: true } },
            storageLocation: { select: { id: true, code: true } },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({ product });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load product" }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiTenantContext("products:write");
    const { id } = await params;

    const existing = await prisma.product.findFirst({
      where: { id, businessId: ctx.businessId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = productSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.sku !== existing.sku) {
      const skuConflict = await prisma.product.findFirst({
        where: { businessId: ctx.businessId, sku: data.sku, id: { not: id } },
      });
      if (skuConflict) {
        return NextResponse.json({ error: `SKU "${data.sku}" is already used` }, { status: 409 });
      }
    }

    const product = await prisma.product.update({
      where: { id: existing.id },
      data: {
        name: data.name,
        sku: data.sku,
        categoryId: data.categoryId || null,
        defaultWarehouseId: data.defaultWarehouseId || null,
        description: data.description || null,
        unitOfMeasurement: data.unitOfMeasurement,
        lowStockThreshold: data.lowStockThreshold,
        isActive: data.isActive,
      },
      include: {
        category: { select: { id: true, name: true } },
        defaultWarehouse: { select: { id: true, name: true } },
        _count: { select: { boxes: { where: { status: "AVAILABLE" } } } },
      },
    });

    return NextResponse.json({ product });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiTenantContext("products:delete");
    const { id } = await params;

    const product = await prisma.product.findFirst({
      where: { id, businessId: ctx.businessId },
      include: { _count: { select: { boxes: true } } },
    });
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    if (product._count.boxes > 0) {
      // Preserve historical traceability by deactivating instead of hard deleting
      await prisma.product.update({
        where: { id: product.id },
        data: { isActive: false },
      });
      return NextResponse.json({ deactivated: true });
    }

    await prisma.product.delete({ where: { id: product.id } });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}
