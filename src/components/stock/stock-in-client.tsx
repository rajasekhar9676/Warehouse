"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine,
  CheckCircle2,
  Plus,
  Trash2,
  AlertTriangle,
  Loader2,
  XCircle,
} from "lucide-react";
import { QrScanner } from "@/components/scanner/qr-scanner";
import { BoxStatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatQuantity } from "@/lib/utils";
import type { BoxStatus } from "@prisma/client";

interface WarehouseOption {
  id: string;
  name: string;
  storageLocations: Array<{ id: string; code: string }>;
}

interface PendingReceiptOption {
  id: string;
  referenceNumber: string;
  warehouseId: string;
  supplierName: string | null;
}

interface StagedBox {
  boxId: string;
  boxNumber: string;
  productName: string;
  sku: string;
  quantity: number;
  unitOfMeasurement: string;
  status: BoxStatus;
  idempotencyKey: string;
}

export function StockInClient({
  warehouses,
  initialReceipts,
}: {
  warehouses: WarehouseOption[];
  initialReceipts: PendingReceiptOption[];
}) {
  const router = useRouter();
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id || "");
  const [receipts, setReceipts] = useState(initialReceipts);
  const [receiptId, setReceiptId] = useState("");
  const [storageLocationId, setStorageLocationId] = useState("");
  const [completeReceipt, setCompleteReceipt] = useState(true);
  const [notes, setNotes] = useState("");

  // New receipt inline creator
  const [showNewReceipt, setShowNewReceipt] = useState(false);
  const [supplierName, setSupplierName] = useState("");
  const [creatingReceipt, setCreatingReceipt] = useState(false);

  // Session scan state & metrics
  const [staged, setStaged] = useState<StagedBox[]>([]);
  const [totalScanned, setTotalScanned] = useState(0);
  const [duplicateScans, setDuplicateScans] = useState(0);
  const [invalidScans, setInvalidScans] = useState(0);
  const [alreadyAvailableCount, setAlreadyAvailableCount] = useState(0);
  const [receivedCount, setReceivedCount] = useState(0);
  const [receivedQty, setReceivedQty] = useState(0);

  const [lastAlert, setLastAlert] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);
  const [committing, setCommitting] = useState(false);

  const selectedWarehouse = warehouses.find((w) => w.id === warehouseId);
  const warehouseLocations = useMemo(
    () => selectedWarehouse?.storageLocations ?? [],
    [selectedWarehouse]
  );
  const warehouseReceipts = useMemo(
    () => receipts.filter((r) => r.warehouseId === warehouseId),
    [receipts, warehouseId]
  );

  async function handleCreateReceipt() {
    if (!warehouseId) return;
    setCreatingReceipt(true);
    const res = await fetch("/api/stock-in/receipts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ warehouseId, supplierName }),
    });
    const data = await res.json();
    setCreatingReceipt(false);
    if (res.ok && data.receipt) {
      setReceipts((prev) => [data.receipt, ...prev]);
      setReceiptId(data.receipt.id);
      setSupplierName("");
      setShowNewReceipt(false);
      setLastAlert({
        type: "success",
        text: `Created pending receipt ${data.receipt.referenceNumber}`,
      });
    } else {
      setLastAlert({ type: "error", text: data.error || "Could not create receipt" });
    }
  }

  async function handleScan(code: string) {
    setTotalScanned((n) => n + 1);

    const res = await fetch(`/api/boxes/lookup?code=${encodeURIComponent(code)}`);
    const data = await res.json();

    if (!res.ok || !data.found || !data.box) {
      setInvalidScans((n) => n + 1);
      setLastAlert({ type: "error", text: `Invalid QR code: "${code}" not found.` });
      return;
    }

    const box = data.box;

    if (staged.some((s) => s.boxId === box.id)) {
      setDuplicateScans((n) => n + 1);
      setLastAlert({
        type: "warning",
        text: `Duplicate scan ignored: ${box.boxNumber} is already in your confirmation list.`,
      });
      return;
    }

    if (box.status === "AVAILABLE") {
      setAlreadyAvailableCount((n) => n + 1);
      setLastAlert({
        type: "warning",
        text: `${box.boxNumber} (${box.productName}) is already AVAILABLE in inventory.`,
      });
      return;
    }

    if (box.status !== "CREATED") {
      setInvalidScans((n) => n + 1);
      setLastAlert({
        type: "error",
        text: `${box.boxNumber} has status ${box.status} and cannot be received.`,
      });
      return;
    }

    setStaged((prev) => [
      {
        boxId: box.id,
        boxNumber: box.boxNumber,
        productName: box.productName,
        sku: box.sku,
        quantity: Number(box.quantity),
        unitOfMeasurement: box.unitOfMeasurement,
        status: box.status,
        idempotencyKey: crypto.randomUUID(),
      },
      ...prev,
    ]);

    setLastAlert({
      type: "success",
      text: `Staged ${box.boxNumber} · ${box.productName} (${formatQuantity(box.quantity)} ${box.unitOfMeasurement})`,
    });
  }

  function removeStaged(boxId: string) {
    setStaged((prev) => prev.filter((item) => item.boxId !== boxId));
  }

  async function handleConfirmStockIn() {
    if (staged.length === 0 || !warehouseId) return;
    setCommitting(true);
    setLastAlert(null);

    const res = await fetch("/api/stock-in/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        warehouseId,
        receiptId: receiptId || null,
        storageLocationId: storageLocationId || null,
        completeReceipt,
        notes,
        items: staged.map((s) => ({
          boxId: s.boxId,
          idempotencyKey: s.idempotencyKey,
        })),
      }),
    });
    const data = await res.json();
    setCommitting(false);

    if (!res.ok) {
      setLastAlert({ type: "error", text: data.error || "Stock-in failed" });
      return;
    }

    const succeededIds = new Set<string>(
      (data.outcomes || [])
        .filter((o: { status: string }) => o.status !== "REJECTED")
        .map((o: { boxId: string }) => o.boxId)
    );

    const newlyReceivedBoxes = staged.filter((s) => succeededIds.has(s.boxId));
    const addedQty = newlyReceivedBoxes.reduce((sum, b) => sum + b.quantity, 0);

    setReceivedCount((n) => n + data.succeededCount);
    setReceivedQty((q) => q + addedQty);
    setStaged((prev) => prev.filter((s) => !succeededIds.has(s.boxId)));

    if (completeReceipt && receiptId && data.succeededCount > 0) {
      setReceipts((prev) => prev.filter((r) => r.id !== receiptId));
      setReceiptId("");
    }

    setLastAlert({
      type: data.rejectedCount > 0 ? "warning" : "success",
      text: `Receipt ${data.referenceNumber}: ${data.succeededCount} box(es) received into AVAILABLE stock${
        data.rejectedCount > 0 ? `, ${data.rejectedCount} rejected` : ""
      }.`,
    });
    router.refresh();
  }

  const stagedQty = staged.reduce((sum, b) => sum + b.quantity, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Stock In (Receive)</h1>
        <p className="text-sm text-slate-500">
          Scan incoming QR-labeled boxes to move them from CREATED into AVAILABLE warehouse inventory.
        </p>
      </div>

      {/* Live Session Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-slate-500">Total Scanned</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{totalScanned}</p>
          </CardContent>
        </Card>
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardContent className="p-3.5">
            <p className="text-xs text-emerald-700">Received Boxes</p>
            <p className="mt-1 text-xl font-bold text-emerald-700">{receivedCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-slate-500">Qty Received</p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {formatQuantity(receivedQty)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-slate-500">Duplicate Scans</p>
            <p className="mt-1 text-xl font-bold text-amber-700">{duplicateScans}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-slate-500">Already Available</p>
            <p className="mt-1 text-xl font-bold text-amber-700">{alreadyAvailableCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-slate-500">Invalid QR</p>
            <p className="mt-1 text-xl font-bold text-red-600">{invalidScans}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Warehouse/Receipt Config + Camera Scanner */}
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>1. Receiving Session Setup</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Receiving Warehouse</Label>
                  <select
                    value={warehouseId}
                    onChange={(e) => {
                      setWarehouseId(e.target.value);
                      setReceiptId("");
                      setStorageLocationId("");
                    }}
                    className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>Assign Storage Location (optional)</Label>
                  <select
                    value={storageLocationId}
                    onChange={(e) => setStorageLocationId(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="">Keep box default / unassigned</option>
                    {warehouseLocations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Stock Receipt</Label>
                  <button
                    type="button"
                    onClick={() => setShowNewReceipt((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Pending Receipt
                  </button>
                </div>
                <select
                  value={receiptId}
                  onChange={(e) => setReceiptId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">Auto-create receipt on confirm</option>
                  {warehouseReceipts.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.referenceNumber} {r.supplierName ? `(${r.supplierName})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {showNewReceipt && (
                <div className="flex gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <Input
                    placeholder="Supplier / source name (optional)"
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                  />
                  <Button type="button" onClick={handleCreateReceipt} disabled={creatingReceipt}>
                    {creatingReceipt ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create"}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle>2. Scan Incoming Boxes</CardTitle>
              <CardDescription>
                Scan one or multiple box QR codes before confirming the batch.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <QrScanner onScan={handleScan} autoStart={false} continuous compact />

              {lastAlert && (
                <div
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
                    lastAlert.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : lastAlert.type === "warning"
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-red-200 bg-red-50 text-red-900"
                  }`}
                >
                  {lastAlert.type === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : lastAlert.type === "warning" ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  )}
                  <span>{lastAlert.text}</span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Staged Scans Queue */}
        <div className="lg:col-span-5">
          <Card className="sticky top-20">
            <CardHeader>
              <CardTitle>3. Confirm Stock In ({staged.length} staged)</CardTitle>
              <CardDescription>
                Review scanned boxes below. Total staged quantity: {formatQuantity(stagedQty)}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {staged.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                  No boxes staged yet. Scan a QR label to add it here.
                </div>
              ) : (
                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                  {staged.map((item) => (
                    <div
                      key={item.boxId}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            {item.boxNumber}
                          </span>
                          <BoxStatusBadge status={item.status} />
                        </div>
                        <p className="truncate font-medium text-slate-700">{item.productName}</p>
                        <p className="text-xs text-slate-500">
                          SKU: {item.sku} · Qty: {formatQuantity(item.quantity)}{" "}
                          {item.unitOfMeasurement}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeStaged(item.boxId)}
                        title="Cancel unconfirmed scan"
                      >
                        <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <Label>Receiving Notes (optional)</Label>
                <Input
                  placeholder="Vehicle number, dock, or batch remark"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={completeReceipt}
                  onChange={(e) => setCompleteReceipt(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Mark receipt as COMPLETED after confirmation
              </label>

              <Button
                size="lg"
                variant="success"
                className="w-full"
                disabled={staged.length === 0 || committing}
                onClick={handleConfirmStockIn}
              >
                {committing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowDownToLine className="h-4 w-4" />
                )}
                Confirm Stock In ({staged.length} boxes)
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
