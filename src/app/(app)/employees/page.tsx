import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { EmployeesClient } from "@/components/employees/employees-client";

export default async function EmployeesPage() {
  const ctx = await requireTenantContext("employees:manage");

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
      select: { id: true, name: true, email: true, role: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <EmployeesClient
      currentUserId={ctx.user.id}
      initialMembers={memberships}
      initialInvitations={invitations}
    />
  );
}
