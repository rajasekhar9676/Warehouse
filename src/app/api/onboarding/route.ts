import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { onboardingSchema } from "@/lib/validators";
import { getCurrentSession } from "@/lib/auth";
import { isValidTimezone, slugify } from "@/lib/utils";

export async function POST(req: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = onboardingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid onboarding data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const timezone = isValidTimezone(data.timezone) ? data.timezone : "UTC";
    const baseSlug = slugify(data.businessName) || "workspace";
    const uniqueSlug = `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;

    const business = await prisma.$transaction(async (tx) => {
      const createdBusiness = await tx.business.create({
        data: {
          name: data.businessName,
          slug: uniqueSlug,
          ownerName: data.ownerName,
          email: data.email,
          phone: data.phone,
          address: data.address,
          timezone,
        },
      });

      await tx.membership.create({
        data: {
          businessId: createdBusiness.id,
          userId: session.user.id,
          role: "OWNER",
          status: "ACTIVE",
        },
      });

      await tx.boxSequence.create({
        data: {
          businessId: createdBusiness.id,
          prefix: "BOX",
          nextNumber: 1,
        },
      });

      // Seed default starter categories for the workspace
      await tx.category.createMany({
        data: [
          { businessId: createdBusiness.id, name: "General Goods" },
          { businessId: createdBusiness.id, name: "Packaging" },
          { businessId: createdBusiness.id, name: "Electronics" },
        ],
      });

      if (data.initialWarehouseName && data.initialWarehouseName.trim().length >= 2) {
        await tx.warehouse.create({
          data: {
            businessId: createdBusiness.id,
            name: data.initialWarehouseName.trim(),
            code: "WH-01",
            address: data.initialWarehouseAddress?.trim() || data.address,
            contactPerson: data.ownerName,
            contactPhone: data.phone,
            status: "ACTIVE",
          },
        });
      }

      await tx.session.update({
        where: { id: session.sessionId },
        data: { activeBusinessId: createdBusiness.id },
      });

      await tx.auditLog.create({
        data: {
          businessId: createdBusiness.id,
          userId: session.user.id,
          action: "BUSINESS_ONBOARDED",
          entityType: "Business",
          entityId: createdBusiness.id,
          metadata: { businessName: createdBusiness.name },
        },
      });

      return createdBusiness;
    });

    return NextResponse.json({ business, redirectTo: "/dashboard" }, { status: 201 });
  } catch (err) {
    console.error("Onboarding error:", err);
    return NextResponse.json({ error: "Failed to create workspace" }, { status: 500 });
  }
}
