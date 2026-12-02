import { requireTenantContext } from "@/lib/auth";
import { AppShell } from "@/components/layout/app-shell";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireTenantContext();

  return (
    <AppShell
      user={ctx.user}
      business={{
        id: ctx.business.id,
        name: ctx.business.name,
        timezone: ctx.business.timezone,
      }}
      role={ctx.role}
      businesses={ctx.memberships.map((m) => ({
        id: m.business.id,
        name: m.business.name,
        role: m.role,
      }))}
    >
      {children}
    </AppShell>
  );
}
