import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { storageLocationSchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const ctx = await requireApiTenantContext("warehouses:view");
    const { searchParams } = new URL(req.url);
    const warehouseId = searchParams.get("warehouseId") || undefined;

    const locations = await prisma.storageLocation.findMany({
      where: {
        businessId: ctx.businessId,
        ...(warehouseId ? { warehouseId } : {}),
      },
      include: {
        warehouse: { select: { id: true, name: true, code: true } },
      },
      orderBy: [{ warehouse: { name: "asc" } }, { code: "asc" }],
    });

    return NextResponse.json({ locations });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load storage locations" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireApiTenantContext("locations:manage");
    const body = await req.json();
    const parsed = storageLocationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid storage location" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const warehouse = await prisma.warehouse.findFirst({
      where: { id: data.warehouseId, businessId: ctx.businessId },
    });
    if (!warehouse) {
      return NextResponse.json({ error: "Warehouse not found" }, { status: 404 });
    }

    const parts = [data.zone, data.rack, data.shelf, data.bin]
      .filter((p): p is string => Boolean(p && p.trim()))
      .map((p) => p.trim().toUpperCase().replace(/\s+/g, "-"));
    const code = parts.join(" / ");

    const existing = await prisma.storageLocation.findFirst({
      where: { warehouseId: warehouse.id, code },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Location "${code}" already exists in ${warehouse.name}` },
        { status: 409 }
      );
    }

    const location = await prisma.storageLocation.create({
      data: {
        businessId: ctx.businessId,
        warehouseId: warehouse.id,
        zone: data.zone.trim(),
        rack: data.rack.trim(),
        shelf: data.shelf.trim(),
        bin: data.bin?.trim() || null,
        code,
      },
    });

    return NextResponse.json({ location }, { status: 201 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create storage location" }, { status: 500 });
  }
}
