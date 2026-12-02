import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { WarehousesClient } from "@/components/warehouses/warehouses-client";

export default async function WarehousesPage() {
  const ctx = await requireTenantContext("warehouses:view");

  const warehouses = await prisma.warehouse.findMany({
    where: { businessId: ctx.businessId },
    include: {
      storageLocations: { orderBy: { code: "asc" } },
      _count: { select: { boxes: { where: { status: "AVAILABLE" } } } },
    },
    orderBy: { name: "asc" },
  });

  const rows = warehouses.map((w) => ({
    id: w.id,
    name: w.name,
    code: w.code,
    address: w.address,
    contactPerson: w.contactPerson,
    contactPhone: w.contactPhone,
    status: w.status,
    availableBoxes: w._count.boxes,
    storageLocations: w.storageLocations.map((l) => ({
      id: l.id,
      zone: l.zone,
      rack: l.rack,
      shelf: l.shelf,
      bin: l.bin,
      code: l.code,
    })),
  }));

  return (
    <WarehousesClient
      initialWarehouses={rows}
      canManageWarehouses={hasPermission(ctx.role, "warehouses:manage")}
      canManageLocations={hasPermission(ctx.role, "locations:manage")}
    />
  );
}
