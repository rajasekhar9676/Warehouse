import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { warehouseSchema } from "@/lib/validators";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiTenantContext("warehouses:manage");
    const { id } = await params;

    const existing = await prisma.warehouse.findFirst({
      where: { id, businessId: ctx.businessId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Warehouse not found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = warehouseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid warehouse data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const warehouse = await prisma.warehouse.update({
      where: { id: existing.id },
      data: {
        name: data.name,
        code: data.code,
        address: data.address,
        contactPerson: data.contactPerson,
        contactPhone: data.contactPhone || null,
        status: data.status,
      },
    });

    return NextResponse.json({ warehouse });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update warehouse" }, { status: 500 });
  }
}
