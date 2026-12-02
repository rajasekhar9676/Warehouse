import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { createReceiptSchema } from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const ctx = await requireApiTenantContext("stock:in");
    const { searchParams } = new URL(req.url);
    const warehouseId = searchParams.get("warehouseId") || undefined;

    const receipts = await prisma.stockReceipt.findMany({
      where: {
        businessId: ctx.businessId,
        status: "PENDING",
        ...(warehouseId ? { warehouseId } : {}),
      },
      include: {
        warehouse: { select: { id: true, name: true } },
        _count: { select: { boxes: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ receipts });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load pending receipts" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireApiTenantContext("stock:in");
    const body = await req.json();
    const parsed = createReceiptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid receipt details" },
        { status: 400 }
      );
    }

    const warehouse = await prisma.warehouse.findFirst({
      where: {
        id: parsed.data.warehouseId,
        businessId: ctx.businessId,
        status: "ACTIVE",
      },
    });
    if (!warehouse) {
      return NextResponse.json({ error: "Active warehouse not found" }, { status: 404 });
    }

    const referenceNumber = `RCV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;

    const receipt = await prisma.stockReceipt.create({
      data: {
        businessId: ctx.businessId,
        warehouseId: warehouse.id,
        createdById: ctx.user.id,
        referenceNumber,
        supplierName: parsed.data.supplierName || null,
        notes: parsed.data.notes || null,
        status: "PENDING",
      },
      include: {
        warehouse: { select: { id: true, name: true } },
        _count: { select: { boxes: true } },
      },
    });

    return NextResponse.json({ receipt }, { status: 201 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create receipt" }, { status: 500 });
  }
}
