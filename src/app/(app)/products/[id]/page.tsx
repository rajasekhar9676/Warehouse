import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, QrCode, Boxes } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/auth";
import { formatDateTime, formatQuantity } from "@/lib/utils";
import { hasPermission } from "@/lib/rbac";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BoxStatusBadge } from "@/components/ui/status-badge";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireTenantContext("products:view");
  const { id } = await params;

  const product = await prisma.product.findFirst({
    where: { id, businessId: ctx.businessId },
    include: {
      category: true,
      defaultWarehouse: true,
      boxes: {
        include: {
          warehouse: { select: { name: true } },
          storageLocation: { select: { code: true } },
        },
        orderBy: { boxNumber: "desc" },
      },
    },
  });

  if (!product) {
    notFound();
  }

  const availableBoxes = product.boxes.filter((b) => b.status === "AVAILABLE").length;
  const totalAvailableQty = product.boxes
    .filter((b) => b.status === "AVAILABLE")
    .reduce((acc, b) => acc + Number(b.quantity), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/products"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Products
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{product.name}</h1>
            <Badge variant="default" className="font-mono">
              {product.sku}
            </Badge>
            <Badge variant={product.isActive ? "success" : "muted"}>
              {product.isActive ? "Active" : "Inactive"}
            </Badge>
          </div>
          {product.description && <p className="mt-1 text-sm text-slate-600">{product.description}</p>}
        </div>

        {hasPermission(ctx.role, "qr:generate") && (
          <Button asChild>
            <Link href={`/qr-labels?productId=${product.id}`}>
              <QrCode className="h-4 w-4" />
              Generate QR Labels
            </Link>
          </Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Boxes</CardDescription>
            <CardTitle className="text-2xl">{product.boxes.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader className="pb-2">
            <CardDescription className="text-emerald-700">Available Boxes</CardDescription>
            <CardTitle className="text-2xl text-emerald-700">{availableBoxes}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Available Quantity</CardDescription>
            <CardTitle className="text-2xl">
              {formatQuantity(totalAvailableQty)} {product.unitOfMeasurement}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Category / Threshold</CardDescription>
            <CardTitle className="text-base">
              {product.category?.name || "Uncategorized"} · Min {product.lowStockThreshold} boxes
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Boxes className="h-5 w-5 text-slate-600" />
            Physical Boxes ({product.boxes.length})
          </CardTitle>
          <CardDescription>
            Every physical box has a unique box number and opaque QR token.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {product.boxes.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No physical boxes created for this product yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3 pr-4 font-semibold">Box ID</th>
                    <th className="py-3 pr-4 font-semibold">Quantity</th>
                    <th className="py-3 pr-4 font-semibold">Status</th>
                    <th className="py-3 pr-4 font-semibold">Warehouse</th>
                    <th className="py-3 pr-4 font-semibold">Location</th>
                    <th className="py-3 font-semibold">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {product.boxes.map((box) => (
                    <tr key={box.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-mono font-semibold text-slate-900">
                        {box.boxNumber}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        {formatQuantity(box.quantity)} {box.unitOfMeasurement}
                      </td>
                      <td className="py-3 pr-4">
                        <BoxStatusBadge status={box.status} />
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{box.warehouse.name}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                        {box.storageLocation?.code || "Unassigned"}
                      </td>
                      <td className="py-3 text-slate-500">
                        {formatDateTime(box.createdAt, ctx.business.timezone)}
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
