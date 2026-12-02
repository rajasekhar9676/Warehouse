import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";

const categorySchema = z.object({
  name: z.string().trim().min(2, "Category name is required").max(80),
  description: z.string().trim().max(255).optional().or(z.literal("")),
});

export async function GET() {
  try {
    const ctx = await requireApiTenantContext("products:view");
    const categories = await prisma.category.findMany({
      where: { businessId: ctx.businessId },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ categories });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load categories" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireApiTenantContext("products:write");
    const body = await req.json();
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid category" },
        { status: 400 }
      );
    }

    const existing = await prisma.category.findFirst({
      where: { businessId: ctx.businessId, name: parsed.data.name },
    });
    if (existing) {
      return NextResponse.json({ error: "Category already exists" }, { status: 409 });
    }

    const category = await prisma.category.create({
      data: {
        businessId: ctx.businessId,
        name: parsed.data.name,
        description: parsed.data.description || null,
      },
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}
