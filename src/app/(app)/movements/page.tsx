import Link from "next/link";
import type { MovementType } from "@prisma/client";
import { Download, History } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { formatDateTime, formatQuantity } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { MovementTypeBadge } from "@/components/ui/status-badge";

export default async function MovementsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    type?: string;
    warehouseId?: string;
    productId?: string;
    userId?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const ctx = await requireTenantContext("movements:view");
  const sp = await searchParams;
  const q = sp.q?.trim() || "";
  const type = (sp.type || "") as MovementType | "";
  const warehouseId = sp.warehouseId || "";
  const productId = sp.productId || "";
  const userId = sp.userId || "";
  const from = sp.from || "";
  const to = sp.to || "";

  const [movements, warehouses, products, members] = await Promise.all([
    prisma.stockMovement.findMany({
      where: {
        businessId: ctx.businessId,
        ...(type ? { movementType: type } : {}),
        ...(warehouseId ? { warehouseId } : {}),
        ...(productId ? { productId } : {}),
        ...(userId ? { performedById: userId } : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
                ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { box: { boxNumber: { contains: q.toUpperCase() } } },
                { product: { sku: { contains: q.toUpperCase() } } },
                { product: { name: { contains: q } } },
                { referenceNumber: { contains: q.toUpperCase() } },
              ],
            }
          : {}),
      },
      include: {
        box: { select: { boxNumber: true } },
        product: { select: { name: true, sku: true, unitOfMeasurement: true } },
        warehouse: { select: { name: true } },
        storageLocation: { select: { code: true } },
        performedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 250,
    }),
    prisma.warehouse.findMany({
      where: { businessId: ctx.businessId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.product.findMany({
      where: { businessId: ctx.businessId },
      select: { id: true, name: true, sku: true },
      orderBy: { name: "asc" },
    }),
    prisma.membership.findMany({
      where: { businessId: ctx.businessId },
      include: { user: { select: { id: true, name: true } } },
    }),
  ]);

  const exportParams = new URLSearchParams();
  if (q) exportParams.set("q", q);
  if (type) exportParams.set("type", type);
  if (warehouseId) exportParams.set("warehouseId", warehouseId);
  if (productId) exportParams.set("productId", productId);
  if (userId) exportParams.set("userId", userId);
  if (from) exportParams.set("from", from);
  if (to) exportParams.set("to", to);

  const canExport = hasPermission(ctx.role, "reports:export");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Stock Movement History
          </h1>
          <p className="text-sm text-slate-500">
            Immutable audit trail of every box status change, receipt, dispatch, and bin transfer.
          </p>
        </div>

        {canExport && (
          <Button variant="outline" asChild>
            <a href={`/api/movements/export?${exportParams.toString()}`}>
              <Download className="h-4 w-4" />
              Export CSV
            </a>
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="pb-4">
          <form method="GET" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            <Input
              name="q"
              defaultValue={q}
              placeholder="Box ID, SKU, or Ref..."
              className="lg:col-span-2"
            />
            <select
              name="type"
              defaultValue={type}
              className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            >
              <option value="">All Types</option>
              <option value="STOCK_IN">Stock In</option>
              <option value="STOCK_OUT">Stock Out</option>
              <option value="DAMAGE">Damage</option>
              <option value="ADJUSTMENT">Adjustment</option>
              <option value="LOCATION_TRANSFER">Location Transfer</option>
              <option value="REVERSAL">Reversal</option>
            </select>
            <select
              name="warehouseId"
              defaultValue={warehouseId}
              className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            >
              <option value="">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <select
              name="productId"
              defaultValue={productId}
              className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            >
              <option value="">All Products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
            <select
              name="userId"
              defaultValue={userId}
              className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            >
              <option value="">All Employees</option>
              {members.map((m) => (
                <option key={m.user.id} value={m.user.id}>
                  {m.user.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                Filter
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href="/movements">Reset</Link>
              </Button>
            </div>
            <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
              <span className="text-xs text-slate-500">From:</span>
              <Input type="date" name="from" defaultValue={from} />
              <span className="text-xs text-slate-500">To:</span>
              <Input type="date" name="to" defaultValue={to} />
            </div>
          </form>
        </CardHeader>

        <CardContent>
          {movements.length === 0 ? (
            <div className="py-12 text-center">
              <History className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">No movement records found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3 pr-4 font-semibold">Timestamp</th>
                    <th className="py-3 pr-4 font-semibold">Box ID</th>
                    <th className="py-3 pr-4 font-semibold">Product</th>
                    <th className="py-3 pr-4 font-semibold">Type</th>
                    <th className="py-3 pr-4 font-semibold">Transition</th>
                    <th className="py-3 pr-4 font-semibold">Qty</th>
                    <th className="py-3 pr-4 font-semibold">Warehouse / Bin</th>
                    <th className="py-3 pr-4 font-semibold">User</th>
                    <th className="py-3 font-semibold">Ref / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/80">
                      <td className="whitespace-nowrap py-3 pr-4 text-xs text-slate-600">
                        {formatDateTime(m.createdAt, ctx.business.timezone)}
                      </td>
                      <td className="py-3 pr-4 font-mono font-semibold text-slate-900">
                        {m.box.boxNumber}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">{m.product.name}</p>
                        <p className="font-mono text-xs text-slate-500">{m.product.sku}</p>
                      </td>
                      <td className="py-3 pr-4">
                        <MovementTypeBadge type={m.movementType} />
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 font-mono text-xs text-slate-600">
                        {m.previousStatus} → {m.newStatus}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-slate-800">
                        {formatQuantity(m.quantity)} {m.product.unitOfMeasurement}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        <p>{m.warehouse.name}</p>
                        {m.storageLocation && (
                          <p className="font-mono text-slate-400">{m.storageLocation.code}</p>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{m.performedBy.name}</td>
                      <td className="py-3 text-xs text-slate-500">
                        {m.referenceNumber && (
                          <span className="block font-mono font-semibold text-slate-700">
                            {m.referenceNumber}
                          </span>
                        )}
                        {m.notes || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
