import { requireTenantContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { QuickScanClient } from "@/components/scanner/quick-scan-client";

export default async function QuickScanPage() {
  const ctx = await requireTenantContext("inventory:view");

  return (
    <QuickScanClient
      canStockIn={hasPermission(ctx.role, "stock:in")}
      canStockOut={hasPermission(ctx.role, "stock:out")}
    />
  );
}
