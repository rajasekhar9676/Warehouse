import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { productSchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const ctx = await requireApiTenantContext("products:view");
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() || "";
    const categoryId = searchParams.get("categoryId")?.trim() || "";

    const products = await prisma.product.findMany({
      where: {
        businessId: ctx.businessId,
        ...(categoryId ? { categoryId } : {}),
        ...(q
          ? {
              OR: [{ name: { contains: q } }, { sku: { contains: q.toUpperCase() } }],
            }
          : {}),
      },
      include: {
        category: { select: { id: true, name: true } },
        defaultWarehouse: { select: { id: true, name: true } },
        _count: {
          select: {
            boxes: { where: { status: "AVAILABLE" } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ products });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load products" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireApiTenantContext("products:write");
    const body = await req.json();
    const parsed = productSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid product details" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const existingSku = await prisma.product.findFirst({
      where: { businessId: ctx.businessId, sku: data.sku },
    });
    if (existingSku) {
      return NextResponse.json(
        { error: `SKU "${data.sku}" already exists in your workspace` },
        { status: 409 }
      );
    }

    if (data.categoryId) {
      const cat = await prisma.category.findFirst({
        where: { id: data.categoryId, businessId: ctx.businessId },
      });
      if (!cat) {
        return NextResponse.json({ error: "Invalid category" }, { status: 400 });
      }
    }

    if (data.defaultWarehouseId) {
      const wh = await prisma.warehouse.findFirst({
        where: { id: data.defaultWarehouseId, businessId: ctx.businessId },
      });
      if (!wh) {
        return NextResponse.json({ error: "Invalid default warehouse" }, { status: 400 });
      }
    }

    const product = await prisma.product.create({
      data: {
        businessId: ctx.businessId,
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

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create product" }, { status: 500 });
  }
}
