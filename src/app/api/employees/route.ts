import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ApiAuthError,
  generateOpaqueToken,
  hashToken,
  requireApiTenantContext,
} from "@/lib/auth";
import { inviteEmployeeSchema } from "@/lib/validators";

export async function GET() {
  try {
    const ctx = await requireApiTenantContext("employees:manage");

    const [memberships, invitations] = await Promise.all([
      prisma.membership.findMany({
        where: { businessId: ctx.businessId },
        include: {
          user: { select: { id: true, name: true, email: true, phone: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.employeeInvitation.findMany({
        where: {
          businessId: ctx.businessId,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({ memberships, invitations });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load employees" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireApiTenantContext("employees:manage");
    const body = await req.json();
    const parsed = inviteEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid invitation" },
        { status: 400 }
      );
    }

    const existingMember = await prisma.membership.findFirst({
      where: {
        businessId: ctx.businessId,
        user: { email: parsed.data.email },
      },
    });
    if (existingMember) {
      return NextResponse.json(
        { error: "This user is already a member of your workspace" },
        { status: 409 }
      );
    }

    const rawToken = generateOpaqueToken(24);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invitation = await prisma.employeeInvitation.create({
      data: {
        businessId: ctx.businessId,
        email: parsed.data.email,
        name: parsed.data.name,
        role: parsed.data.role,
        tokenHash,
        invitedById: ctx.user.id,
        expiresAt,
      },
    });

    await prisma.auditLog.create({
      data: {
        businessId: ctx.businessId,
        userId: ctx.user.id,
        action: "EMPLOYEE_INVITED",
        entityType: "EmployeeInvitation",
        entityId: invitation.id,
        metadata: { email: parsed.data.email, role: parsed.data.role },
      },
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const inviteUrl = `${appUrl}/accept-invite?token=${encodeURIComponent(rawToken)}`;

    return NextResponse.json({ invitation, inviteUrl }, { status: 201 });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create invitation" }, { status: 500 });
  }
}
