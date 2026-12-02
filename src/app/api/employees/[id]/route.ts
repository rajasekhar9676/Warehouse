import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";

const updateMemberSchema = z.object({
  role: z.enum(["OWNER", "MANAGER", "STAFF"]).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireApiTenantContext("employees:manage");
    const { id } = await params;

    const target = await prisma.membership.findFirst({
      where: { id, businessId: ctx.businessId },
    });
    if (!target) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update" }, { status: 400 });
    }

    if (target.userId === ctx.user.id && parsed.data.status === "SUSPENDED") {
      return NextResponse.json({ error: "You cannot suspend your own account" }, { status: 400 });
    }

    // Ensure at least one active OWNER remains in the business
    if (
      target.role === "OWNER" &&
      ((parsed.data.role && parsed.data.role !== "OWNER") || parsed.data.status === "SUSPENDED")
    ) {
      const ownerCount = await prisma.membership.count({
        where: { businessId: ctx.businessId, role: "OWNER", status: "ACTIVE" },
      });
      if (ownerCount <= 1) {
        return NextResponse.json(
          { error: "At least one active Owner is required for the workspace" },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.membership.update({
      where: { id: target.id },
      data: {
        ...(parsed.data.role ? { role: parsed.data.role } : {}),
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
      },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
      },
    });

    if (updated.status === "SUSPENDED") {
      await prisma.session.deleteMany({
        where: { userId: updated.userId, activeBusinessId: ctx.businessId },
      });
    }

    return NextResponse.json({ membership: updated });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update employee" }, { status: 500 });
  }
}
