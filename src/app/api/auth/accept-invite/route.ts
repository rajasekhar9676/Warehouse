import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { acceptInviteSchema } from "@/lib/validators";
import { createSession, hashPassword, hashToken } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = acceptInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid invitation payload" },
        { status: 400 }
      );
    }

    const tokenHash = hashToken(parsed.data.token);
    const invite = await prisma.employeeInvitation.findUnique({
      where: { tokenHash },
    });

    if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
      return NextResponse.json(
        { error: "Invitation link is invalid or expired" },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);

    const result = await prisma.$transaction(async (tx) => {
      let user = await tx.user.findUnique({ where: { email: invite.email } });
      if (!user) {
        user = await tx.user.create({
          data: {
            name: parsed.data.name,
            email: invite.email,
            phone: parsed.data.phone || null,
            passwordHash,
          },
        });
      }

      await tx.membership.upsert({
        where: {
          businessId_userId: {
            businessId: invite.businessId,
            userId: user.id,
          },
        },
        create: {
          businessId: invite.businessId,
          userId: user.id,
          role: invite.role,
          status: "ACTIVE",
        },
        update: {
          role: invite.role,
          status: "ACTIVE",
        },
      });

      await tx.employeeInvitation.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          businessId: invite.businessId,
          userId: user.id,
          action: "INVITATION_ACCEPTED",
          entityType: "Membership",
          entityId: user.id,
          metadata: { role: invite.role, email: invite.email },
        },
      });

      return user;
    });

    await createSession(result.id, invite.businessId);
    return NextResponse.json({ redirectTo: "/dashboard" });
  } catch (err) {
    console.error("Accept invite error:", err);
    return NextResponse.json({ error: "Failed to accept invitation" }, { status: 500 });
  }
}
