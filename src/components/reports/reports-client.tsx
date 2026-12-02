"use client";

import { Download } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BoxStatusBadge } from "@/components/ui/status-badge";
import { formatDateTime, formatQuantity } from "@/lib/utils";
import type { BoxStatus } from "@prisma/client";

export interface ReportsPayload {
  timezone: string;
  canExport: boolean;
  currentStock: Array<{
    id: string;
    boxNumber: string;
    productName: string;
    sku: string;
    quantity: string;
    unit: string;
    warehouseName: string;
    locationCode: string | null;
    receivedAt: string | null;
  }>;
  stockInHistory: Array<{
    id: string;
    createdAt: string;
    boxNumber: string;
    productName: string;
    sku: string;
    quantity: string;
    unit: string;
    warehouseName: string;
    userName: string;
    referenceNumber: string | null;
  }>;
  stockOutHistory: Array<{
    id: string;
    createdAt: string;
    boxNumber: string;
    productName: string;
    sku: string;
    quantity: string;
    unit: string;
    warehouseName: string;
    userName: string;
    referenceNumber: string | null;
  }>;
  productStock: Array<{
    id: string;
    name: string;
    sku: string;
    unit: string;
    availableBoxes: number;
    availableQty: number;
    lowStockThreshold: number;
  }>;
  warehouseStock: Array<{
    id: string;
    name: string;
    code: string;
    available: number;
    dispatched: number;
    damaged: number;
    pending: number;
  }>;
  damagedStock: Array<{
    id: string;
    boxNumber: string;
    productName: string;
    sku: string;
    quantity: string;
    unit: string;
    warehouseName: string;
    status: BoxStatus;
    updatedAt: string;
  }>;
  employeeSummary: Array<{
    userId: string;
    name: string;
    email: string;
    stockIn: number;
    stockOut: number;
    total: number;
  }>;
  dailySummary: Array<{ day: string; stockIn: number; stockOut: number; total: number }>;
  monthlySummary: Array<{ month: string; stockIn: number; stockOut: number; total: number }>;
}

export function ReportsClient({ data }: { data: ReportsPayload }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reports &amp; Exports</h1>
        <p className="text-sm text-slate-500">
          Operational stock summaries, employee activity, and downloadable CSV reports.
        </p>
      </div>

      <Tabs defaultValue="current-stock">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="current-stock">Current Stock</TabsTrigger>
          <TabsTrigger value="product-stock">Product-Wise</TabsTrigger>
          <TabsTrigger value="warehouse-stock">Warehouse-Wise</TabsTrigger>
          <TabsTrigger value="stock-in">Stock-In History</TabsTrigger>
          <TabsTrigger value="stock-out">Stock-Out History</TabsTrigger>
          <TabsTrigger value="damaged">Damaged Stock</TabsTrigger>
          <TabsTrigger value="employees">Employee Activity</TabsTrigger>
          <TabsTrigger value="summaries">Daily &amp; Monthly</TabsTrigger>
        </TabsList>

        <TabsContent value="current-stock">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Current Available Stock ({data.currentStock.length} boxes)</CardTitle>
                <CardDescription>All boxes currently AVAILABLE across warehouses</CardDescription>
              </div>
              {data.canExport && (
                <Button variant="outline" size="sm" asChild>
                  <a href="/api/reports/export?report=current-stock">
                    <Download className="h-4 w-4" />
                    Export CSV
                  </a>
                </Button>
              )}
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Box ID</th>
                    <th className="py-2.5 pr-4">Product</th>
                    <th className="py-2.5 pr-4">SKU</th>
                    <th className="py-2.5 pr-4">Quantity</th>
                    <th className="py-2.5 pr-4">Warehouse</th>
                    <th className="py-2.5 pr-4">Location</th>
                    <th className="py-2.5">Received At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.currentStock.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-4 font-mono font-semibold">{b.boxNumber}</td>
                      <td className="py-2.5 pr-4">{b.productName}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs">{b.sku}</td>
                      <td className="py-2.5 pr-4">
                        {formatQuantity(b.quantity)} {b.unit}
                      </td>
                      <td className="py-2.5 pr-4">{b.warehouseName}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs">{b.locationCode || "—"}</td>
                      <td className="py-2.5 text-xs text-slate-500">
                        {formatDateTime(b.receivedAt, data.timezone)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="product-stock">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Product-Wise Stock</CardTitle>
                <CardDescription>Aggregated available boxes and units per SKU</CardDescription>
              </div>
              {data.canExport && (
                <Button variant="outline" size="sm" asChild>
                  <a href="/api/reports/export?report=product-stock">
                    <Download className="h-4 w-4" />
                    Export CSV
                  </a>
                </Button>
              )}
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Product</th>
                    <th className="py-2.5 pr-4">SKU</th>
                    <th className="py-2.5 pr-4">Available Boxes</th>
                    <th className="py-2.5 pr-4">Total Qty</th>
                    <th className="py-2.5">Min Threshold</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.productStock.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-4 font-medium">{p.name}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs">{p.sku}</td>
                      <td className="py-2.5 pr-4 font-semibold text-emerald-700">
                        {p.availableBoxes}
                      </td>
                      <td className="py-2.5 pr-4">
                        {formatQuantity(p.availableQty)} {p.unit}
                      </td>
                      <td className="py-2.5 text-slate-500">{p.lowStockThreshold} boxes</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="warehouse-stock">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Warehouse-Wise Stock</CardTitle>
                <CardDescription>Box counts grouped by warehouse and lifecycle status</CardDescription>
              </div>
              {data.canExport && (
                <Button variant="outline" size="sm" asChild>
                  <a href="/api/reports/export?report=warehouse-stock">
                    <Download className="h-4 w-4" />
                    Export CSV
                  </a>
                </Button>
              )}
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Warehouse</th>
                    <th className="py-2.5 pr-4">Code</th>
                    <th className="py-2.5 pr-4">Available</th>
                    <th className="py-2.5 pr-4">Dispatched</th>
                    <th className="py-2.5 pr-4">Damaged</th>
                    <th className="py-2.5">Created (Pending)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.warehouseStock.map((w) => (
                    <tr key={w.id}>
                      <td className="py-2.5 pr-4 font-medium">{w.name}</td>
                      <td className="py-2.5 pr-4 font-mono text-xs">{w.code}</td>
                      <td className="py-2.5 pr-4 font-semibold text-emerald-700">{w.available}</td>
                      <td className="py-2.5 pr-4">{w.dispatched}</td>
                      <td className="py-2.5 pr-4 text-red-600">{w.damaged}</td>
                      <td className="py-2.5 text-slate-500">{w.pending}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="stock-in">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Stock-In History</CardTitle>
                <CardDescription>Recent boxes received into inventory</CardDescription>
              </div>
              {data.canExport && (
                <Button variant="outline" size="sm" asChild>
                  <a href="/api/reports/export?report=stock-in">
                    <Download className="h-4 w-4" />
                    Export CSV
                  </a>
                </Button>
              )}
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Timestamp</th>
                    <th className="py-2.5 pr-4">Box</th>
                    <th className="py-2.5 pr-4">Product</th>
                    <th className="py-2.5 pr-4">Qty</th>
                    <th className="py-2.5 pr-4">Warehouse</th>
                    <th className="py-2.5">By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.stockInHistory.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-4 text-xs text-slate-500">
                        {formatDateTime(m.createdAt, data.timezone)}
                      </td>
                      <td className="py-2.5 pr-4 font-mono font-semibold">{m.boxNumber}</td>
                      <td className="py-2.5 pr-4">
                        {m.productName} ({m.sku})
                      </td>
                      <td className="py-2.5 pr-4 text-emerald-700">
                        +{formatQuantity(m.quantity)} {m.unit}
                      </td>
                      <td className="py-2.5 pr-4">{m.warehouseName}</td>
                      <td className="py-2.5">{m.userName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="stock-out">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Stock-Out History</CardTitle>
                <CardDescription>Recent boxes dispatched out of warehouses</CardDescription>
              </div>
              {data.canExport && (
                <Button variant="outline" size="sm" asChild>
                  <a href="/api/reports/export?report=stock-out">
                    <Download className="h-4 w-4" />
                    Export CSV
                  </a>
                </Button>
              )}
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Timestamp</th>
                    <th className="py-2.5 pr-4">Box</th>
                    <th className="py-2.5 pr-4">Product</th>
                    <th className="py-2.5 pr-4">Qty</th>
                    <th className="py-2.5 pr-4">Warehouse</th>
                    <th className="py-2.5">By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.stockOutHistory.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-4 text-xs text-slate-500">
                        {formatDateTime(m.createdAt, data.timezone)}
                      </td>
                      <td className="py-2.5 pr-4 font-mono font-semibold">{m.boxNumber}</td>
                      <td className="py-2.5 pr-4">
                        {m.productName} ({m.sku})
                      </td>
                      <td className="py-2.5 pr-4 text-red-600">
                        -{formatQuantity(m.quantity)} {m.unit}
                      </td>
                      <td className="py-2.5 pr-4">{m.warehouseName}</td>
                      <td className="py-2.5">{m.userName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="damaged">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Damaged Stock ({data.damagedStock.length})</CardTitle>
                <CardDescription>Unavailable boxes marked damaged</CardDescription>
              </div>
              {data.canExport && (
                <Button variant="outline" size="sm" asChild>
                  <a href="/api/reports/export?report=damaged-stock">
                    <Download className="h-4 w-4" />
                    Export CSV
                  </a>
                </Button>
              )}
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Box</th>
                    <th className="py-2.5 pr-4">Product</th>
                    <th className="py-2.5 pr-4">Qty</th>
                    <th className="py-2.5 pr-4">Warehouse</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.damagedStock.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-4 font-mono font-semibold">{b.boxNumber}</td>
                      <td className="py-2.5 pr-4">
                        {b.productName} ({b.sku})
                      </td>
                      <td className="py-2.5 pr-4">
                        {formatQuantity(b.quantity)} {b.unit}
                      </td>
                      <td className="py-2.5 pr-4">{b.warehouseName}</td>
                      <td className="py-2.5 pr-4">
                        <BoxStatusBadge status={b.status} />
                      </td>
                      <td className="py-2.5 text-xs text-slate-500">
                        {formatDateTime(b.updatedAt, data.timezone)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="employees">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Employee-Wise Movements</CardTitle>
                <CardDescription>Scan and movement volume by team member</CardDescription>
              </div>
              {data.canExport && (
                <Button variant="outline" size="sm" asChild>
                  <a href="/api/reports/export?report=employees">
                    <Download className="h-4 w-4" />
                    Export CSV
                  </a>
                </Button>
              )}
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Employee</th>
                    <th className="py-2.5 pr-4">Email</th>
                    <th className="py-2.5 pr-4">Stock In</th>
                    <th className="py-2.5 pr-4">Stock Out</th>
                    <th className="py-2.5">Total Operations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.employeeSummary.map((e) => (
                    <tr key={e.userId}>
                      <td className="py-2.5 pr-4 font-medium">{e.name}</td>
                      <td className="py-2.5 pr-4 text-slate-500">{e.email}</td>
                      <td className="py-2.5 pr-4 text-emerald-700">{e.stockIn}</td>
                      <td className="py-2.5 pr-4 text-red-600">{e.stockOut}</td>
                      <td className="py-2.5 font-semibold">{e.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="summaries">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Daily Movement Summary</CardTitle>
                <CardDescription>Recent daily stock-in and stock-out totals</CardDescription>
              </CardHeader>
              <CardContent>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2 pr-4">Date</th>
                      <th className="py-2 pr-4">Stock In</th>
                      <th className="py-2 pr-4">Stock Out</th>
                      <th className="py-2">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.dailySummary.map((d) => (
                      <tr key={d.day}>
                        <td className="py-2 pr-4 font-medium">{d.day}</td>
                        <td className="py-2 pr-4 text-emerald-700">{d.stockIn}</td>
                        <td className="py-2 pr-4 text-red-600">{d.stockOut}</td>
                        <td className="py-2 font-semibold">{d.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Monthly Movement Summary</CardTitle>
                <CardDescription>Month-over-month activity across all warehouses</CardDescription>
              </CardHeader>
              <CardContent>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2 pr-4">Month</th>
                      <th className="py-2 pr-4">Stock In</th>
                      <th className="py-2 pr-4">Stock Out</th>
                      <th className="py-2">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.monthlySummary.map((m) => (
                      <tr key={m.month}>
                        <td className="py-2 pr-4 font-medium">{m.month}</td>
                        <td className="py-2 pr-4 text-emerald-700">{m.stockIn}</td>
                        <td className="py-2 pr-4 text-red-600">{m.stockOut}</td>
                        <td className="py-2 font-semibold">{m.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
