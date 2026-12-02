import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { StockOutClient } from "@/components/stock/stock-out-client";

export default async function StockOutPage() {
  const ctx = await requireTenantContext("stock:out");

  const warehouses = await prisma.warehouse.findMany({
    where: { businessId: ctx.businessId, status: "ACTIVE" },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return <StockOutClient warehouses={warehouses} />;
}
