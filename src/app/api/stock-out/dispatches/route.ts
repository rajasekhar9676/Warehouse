import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { createDispatchSchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const ctx = await requireApiTenantContext("stock:out");
    const { searchParams } = new URL(req.url);
    const warehouseId = searchParams.get("warehouseId") || undefined;

    const dispatches = await prisma.stockDispatch.findMany({
      where: {
        businessId: ctx.businessId,
        status: "DRAFT",
        ...(warehouseId ? { warehouseId } : {}),
      },
      include: {
        warehouse: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ dispatches });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load dispatch sessions" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireApiTenantContext("stock:out");
    const body = await req.json();
    const parsed = createDispatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid dispatch details" },
        { status: 400 }
      );
    }

    const warehouse = await prisma.warehouse.findFirst({
      where: {
        id: parsed.data.warehouseId,
        businessId: ctx.businessId,
      },
    });
    if (!warehouse) {
      return NextResponse.json({ error: "Warehouse not found" }, { status: 404 });
    }

    const referenceNumber = `DSP-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;

    const dispatch = await prisma.stockDispatch.create({
      data: {
        businessId: ctx.businessId,
        warehouseId: warehouse.id,
        createdById: ctx.user.id,
        referenceNumber,
        destination: parsed.data.destination || null,
        notes: parsed.data.notes || null,
        status: "DRAFT",
      },
      include: {
        warehouse: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({ dispatch }, { status: 201 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create dispatch session" }, { status: 500 });
  }
}
