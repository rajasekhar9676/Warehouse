import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { warehouseSchema } from "@/lib/validators";

export async function GET() {
  try {
    const ctx = await requireApiTenantContext("warehouses:view");
    const warehouses = await prisma.warehouse.findMany({
      where: { businessId: ctx.businessId },
      include: {
        storageLocations: { orderBy: { code: "asc" } },
        _count: {
          select: {
            boxes: { where: { status: "AVAILABLE" } },
          },
        },
      },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ warehouses });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load warehouses" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireApiTenantContext("warehouses:manage");
    const body = await req.json();
    const parsed = warehouseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid warehouse data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const conflict = await prisma.warehouse.findFirst({
      where: {
        businessId: ctx.businessId,
        OR: [{ name: data.name }, { code: data.code }],
      },
    });
    if (conflict) {
      return NextResponse.json(
        { error: "Warehouse name or code already exists" },
        { status: 409 }
      );
    }

    const warehouse = await prisma.warehouse.create({
      data: {
        businessId: ctx.businessId,
        name: data.name,
        code: data.code,
        address: data.address,
        contactPerson: data.contactPerson,
        contactPhone: data.contactPhone || null,
        status: data.status,
      },
      include: {
        storageLocations: true,
        _count: { select: { boxes: { where: { status: "AVAILABLE" } } } },
      },
    });

    return NextResponse.json({ warehouse }, { status: 201 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create warehouse" }, { status: 500 });
  }
}
