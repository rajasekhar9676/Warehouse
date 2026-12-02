import Link from "next/link";
import {
  Package,
  Boxes,
  CheckCircle2,
  ArrowUpFromLine,
  AlertTriangle,
  ClipboardList,
  ArrowDownToLine,
  Plus,
  QrCode,
  ScanLine,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { formatDateTime, formatQuantity } from "@/lib/utils";
import { hasPermission } from "@/lib/rbac";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  DashboardCharts,
  type DailyActivityPoint,
  type MonthlyMovementPoint,
} from "@/components/dashboard/movement-charts";

export default async function DashboardPage() {
  const ctx = await requireTenantContext();
  const businessId = ctx.businessId;
  const tz = ctx.business.timezone;

  const now = new Date();
  const fourteenDaysAgo = new Date(now.getTime() - 13 * 86400000);
  const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));

  const [
    totalProducts,
    boxStatusCounts,
    pendingReceiptsCount,
    recentStockIns,
    recentStockOuts,
    productsWithAvailable,
    recentMovementsForCharts,
  ] = await Promise.all([
    prisma.product.count({ where: { businessId, isActive: true } }),
    prisma.inventoryBox.groupBy({
      by: ["status"],
      where: { businessId },
      _count: { _all: true },
    }),
    prisma.stockReceipt.count({
      where: { businessId, status: "PENDING" },
    }),
    prisma.stockMovement.findMany({
      where: { businessId, movementType: "STOCK_IN" },
      include: {
        box: { select: { boxNumber: true } },
        product: { select: { name: true, sku: true, unitOfMeasurement: true } },
        warehouse: { select: { name: true } },
        performedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.stockMovement.findMany({
      where: { businessId, movementType: "STOCK_OUT" },
      include: {
        box: { select: { boxNumber: true } },
        product: { select: { name: true, sku: true, unitOfMeasurement: true } },
        warehouse: { select: { name: true } },
        performedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.product.findMany({
      where: { businessId, isActive: true },
      select: {
        id: true,
        name: true,
        sku: true,
        lowStockThreshold: true,
        _count: {
          select: {
            boxes: { where: { status: "AVAILABLE" } },
          },
        },
      },
    }),
    prisma.stockMovement.findMany({
      where: {
        businessId,
        createdAt: { gte: sixMonthsAgo },
      },
      select: {
        movementType: true,
        createdAt: true,
      },
    }),
  ]);

  const countByStatus = new Map(boxStatusCounts.map((r) => [r.status, r._count._all]));
  const availableBoxes = countByStatus.get("AVAILABLE") ?? 0;
  const dispatchedBoxes = countByStatus.get("DISPATCHED") ?? 0;
  const damagedBoxes = countByStatus.get("DAMAGED") ?? 0;
  const createdBoxes = countByStatus.get("CREATED") ?? 0;
  const inactiveBoxes = countByStatus.get("INACTIVE") ?? 0;
  const totalBoxes = availableBoxes + dispatchedBoxes + damagedBoxes + createdBoxes + inactiveBoxes;

  const lowStockProducts = productsWithAvailable
    .filter((p) => p._count.boxes <= p.lowStockThreshold)
    .sort((a, b) => a._count.boxes - b._count.boxes);

  // Build 14-day daily chart series in business timezone
  const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dayLabelFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    month: "short",
    day: "numeric",
  });

  const dailyMap = new Map<string, DailyActivityPoint>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const key = dayKeyFormatter.format(d);
    dailyMap.set(key, {
      date: dayLabelFormatter.format(d),
      stockIn: 0,
      stockOut: 0,
    });
  }

  // Build 6-month chart series
  const monthKeyFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
  });
  const monthLabelFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    month: "short",
    year: "2-digit",
  });

  const monthlyMap = new Map<string, MonthlyMovementPoint>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 15));
    const key = monthKeyFormatter.format(d);
    monthlyMap.set(key, {
      month: monthLabelFormatter.format(d),
      stockIn: 0,
      stockOut: 0,
      other: 0,
    });
  }

  for (const m of recentMovementsForCharts) {
    if (m.createdAt >= fourteenDaysAgo) {
      const dKey = dayKeyFormatter.format(m.createdAt);
      const dayEntry = dailyMap.get(dKey);
      if (dayEntry) {
        if (m.movementType === "STOCK_IN") dayEntry.stockIn += 1;
        else if (m.movementType === "STOCK_OUT") dayEntry.stockOut += 1;
      }
    }
    const mKey = monthKeyFormatter.format(m.createdAt);
    const monthEntry = monthlyMap.get(mKey);
    if (monthEntry) {
      if (m.movementType === "STOCK_IN") monthEntry.stockIn += 1;
      else if (m.movementType === "STOCK_OUT") monthEntry.stockOut += 1;
      else monthEntry.other += 1;
    }
  }

  const dailyData = Array.from(dailyMap.values());
  const monthlyData = Array.from(monthlyMap.values());

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Warehouse Dashboard</h1>
          <p className="text-sm text-slate-500">
            Live box-level inventory summary for {ctx.business.name}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="success" size="sm" asChild>
            <Link href="/stock-in">
              <ArrowDownToLine className="h-4 w-4" />
              Receive Stock
            </Link>
          </Button>
          <Button variant="destructive" size="sm" asChild>
            <Link href="/stock-out">
              <ArrowUpFromLine className="h-4 w-4" />
              Dispatch Stock
            </Link>
          </Button>
          {hasPermission(ctx.role, "products:write") && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/products?new=1">
                <Plus className="h-4 w-4" />
                Add Product
              </Link>
            </Button>
          )}
          {hasPermission(ctx.role, "qr:generate") && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/qr-labels">
                <QrCode className="h-4 w-4" />
                Generate QR Labels
              </Link>
            </Button>
          )}
          <Button size="sm" asChild>
            <Link href="/scan">
              <ScanLine className="h-4 w-4" />
              Scan QR Code
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Active Products</span>
              <Package className="h-4 w-4 text-slate-500" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{totalProducts}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Physical Boxes</span>
              <Boxes className="h-4 w-4 text-slate-500" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{totalBoxes}</CardTitle>
          </CardHeader>
        </Card>

        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-emerald-700">
              <span>Available Boxes</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-700">{availableBoxes}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Dispatched Boxes</span>
              <ArrowUpFromLine className="h-4 w-4 text-red-500" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-slate-900">{dispatchedBoxes}</CardTitle>
          </CardHeader>
        </Card>

        <Card className={damagedBoxes > 0 ? "border-red-200 bg-red-50/40" : ""}>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Damaged Boxes</span>
              <AlertTriangle className="h-4 w-4 text-red-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-red-700">{damagedBoxes}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Pending Receipts</span>
              <ClipboardList className="h-4 w-4 text-amber-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{pendingReceiptsCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Low Stock Notifications */}
      {lowStockProducts.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/60">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-700" />
              <CardTitle className="text-amber-950">
                Low-Stock Notifications ({lowStockProducts.length})
              </CardTitle>
            </div>
            <CardDescription className="text-amber-800">
              Products whose available box count is at or below their configured threshold
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {lowStockProducts.slice(0, 6).map((p) => (
                <Link
                  key={p.id}
                  href={`/products/${p.id}`}
                  className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm hover:border-amber-400"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500">SKU: {p.sku}</p>
                  </div>
                  <Badge variant={p._count.boxes === 0 ? "destructive" : "warning"}>
                    {p._count.boxes} / {p.lowStockThreshold} boxes
                  </Badge>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Charts */}
      <DashboardCharts dailyData={dailyData} monthlyData={monthlyData} />

      {/* Recent Stock-In & Stock-Out Transactions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Stock-In Transactions</CardTitle>
              <CardDescription>Latest boxes received into warehouse stock</CardDescription>
            </div>
            <Link href="/movements?type=STOCK_IN" className="text-xs font-semibold text-slate-700 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {recentStockIns.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No stock-in transactions recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentStockIns.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {m.box.boxNumber} · {m.product.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {m.warehouse.name} · by {m.performedBy.name} · {formatDateTime(m.createdAt, tz)}
                      </p>
                    </div>
                    <Badge variant="success">
                      +{formatQuantity(m.quantity)} {m.product.unitOfMeasurement}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Stock-Out Transactions</CardTitle>
              <CardDescription>Latest boxes dispatched from warehouse stock</CardDescription>
            </div>
            <Link href="/movements?type=STOCK_OUT" className="text-xs font-semibold text-slate-700 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {recentStockOuts.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No stock-out transactions recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentStockOuts.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {m.box.boxNumber} · {m.product.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {m.warehouse.name} · by {m.performedBy.name} · {formatDateTime(m.createdAt, tz)}
                      </p>
                    </div>
                    <Badge variant="destructive">
                      -{formatQuantity(m.quantity)} {m.product.unitOfMeasurement}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
