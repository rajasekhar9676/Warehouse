import { requireTenantContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { SettingsClient } from "@/components/settings/settings-client";

export default async function SettingsPage() {
  const ctx = await requireTenantContext();

  return (
    <SettingsClient
      business={{
        name: ctx.business.name,
        ownerName: ctx.business.ownerName,
        email: ctx.business.email,
        phone: ctx.business.phone,
        address: ctx.business.address,
        timezone: ctx.business.timezone,
      }}
      user={ctx.user}
      canManageBusiness={hasPermission(ctx.role, "business:manage")}
    />
  );
}
