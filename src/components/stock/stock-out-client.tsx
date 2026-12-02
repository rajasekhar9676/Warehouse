"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpFromLine,
  CheckCircle2,
  Trash2,
  AlertTriangle,
  Loader2,
  XCircle,
  ClipboardCheck,
} from "lucide-react";
import { QrScanner } from "@/components/scanner/qr-scanner";
import { BoxStatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatQuantity } from "@/lib/utils";
import type { BoxStatus } from "@prisma/client";

interface WarehouseOption {
  id: string;
  name: string;
}

interface StagedDispatchBox {
  boxId: string;
  boxNumber: string;
  productName: string;
  sku: string;
  quantity: number;
  unitOfMeasurement: string;
  status: BoxStatus;
  idempotencyKey: string;
}

export function StockOutClient({ warehouses }: { warehouses: WarehouseOption[] }) {
  const router = useRouter();
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id || "");
  const [destination, setDestination] = useState("");
  const [notes, setNotes] = useState("");
  const [staged, setStaged] = useState<StagedDispatchBox[]>([]);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);

  // Session counters
  const [totalScanned, setTotalScanned] = useState(0);
  const [dispatchedCount, setDispatchedCount] = useState(0);
  const [dispatchedQty, setDispatchedQty] = useState(0);
  const [invalidScans, setInvalidScans] = useState(0);
  const [alreadyDispatchedCount, setAlreadyDispatchedCount] = useState(0);
  const [unavailableOrDamagedCount, setUnavailableOrDamagedCount] = useState(0);

  const [lastAlert, setLastAlert] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);
  const [committing, setCommitting] = useState(false);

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
      setLastAlert({
        type: "warning",
        text: `Duplicate scan ignored: ${box.boxNumber} is already queued for dispatch.`,
      });
      return;
    }

    if (box.warehouseId !== warehouseId) {
      setUnavailableOrDamagedCount((n) => n + 1);
      setLastAlert({
        type: "error",
        text: `${box.boxNumber} is stored in ${box.warehouseName}, not the selected warehouse.`,
      });
      return;
    }

    if (box.status === "DISPATCHED") {
      setAlreadyDispatchedCount((n) => n + 1);
      setLastAlert({
        type: "error",
        text: `Blocked: ${box.boxNumber} was already DISPATCHED.`,
      });
      return;
    }

    if (box.status !== "AVAILABLE") {
      setUnavailableOrDamagedCount((n) => n + 1);
      setLastAlert({
        type: "error",
        text: `Blocked: ${box.boxNumber} is ${box.status} and cannot be dispatched.`,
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
      text: `Verified AVAILABLE: ${box.boxNumber} · ${box.productName} (${formatQuantity(box.quantity)} ${box.unitOfMeasurement})`,
    });
  }

  function removeStaged(boxId: string) {
    setStaged((prev) => prev.filter((item) => item.boxId !== boxId));
  }

  async function handleConfirmDispatch() {
    if (staged.length === 0 || !warehouseId) return;
    setCommitting(true);

    const res = await fetch("/api/stock-out/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        warehouseId,
        destination,
        notes,
        items: staged.map((s) => ({
          boxId: s.boxId,
          idempotencyKey: s.idempotencyKey,
        })),
      }),
    });
    const data = await res.json();
    setCommitting(false);
    setConfirmDialogOpen(false);

    if (!res.ok) {
      setLastAlert({ type: "error", text: data.error || "Dispatch failed" });
      return;
    }

    const succeededIds = new Set<string>(
      (data.outcomes || [])
        .filter((o: { status: string }) => o.status !== "REJECTED")
        .map((o: { boxId: string }) => o.boxId)
    );

    const completedBoxes = staged.filter((s) => succeededIds.has(s.boxId));
    const addedQty = completedBoxes.reduce((sum, b) => sum + b.quantity, 0);

    setDispatchedCount((n) => n + data.succeededCount);
    setDispatchedQty((q) => q + addedQty);
    setStaged((prev) => prev.filter((s) => !succeededIds.has(s.boxId)));

    setLastAlert({
      type: data.rejectedCount > 0 ? "warning" : "success",
      text: `Dispatch ${data.referenceNumber}: ${data.succeededCount} box(es) dispatched${
        data.rejectedCount > 0 ? `, ${data.rejectedCount} rejected` : ""
      }.`,
    });
    router.refresh();
  }

  const stagedQty = staged.reduce((sum, b) => sum + b.quantity, 0);
  const selectedWarehouseName = warehouses.find((w) => w.id === warehouseId)?.name || "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Stock Out (Dispatch)
        </h1>
        <p className="text-sm text-slate-500">
          Scan AVAILABLE physical boxes leaving the warehouse. Dispatched boxes cannot be scanned out twice.
        </p>
      </div>

      {/* Live Dispatch Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-slate-500">Total Scanned</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{totalScanned}</p>
          </CardContent>
        </Card>
        <Card className="border-red-200 bg-red-50/40">
          <CardContent className="p-3.5">
            <p className="text-xs text-red-700">Dispatched Boxes</p>
            <p className="mt-1 text-xl font-bold text-red-700">{dispatchedCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-slate-500">Qty Dispatched</p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {formatQuantity(dispatchedQty)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-slate-500">Already Dispatched</p>
            <p className="mt-1 text-xl font-bold text-red-600">{alreadyDispatchedCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-slate-500">Damaged / Unavail.</p>
            <p className="mt-1 text-xl font-bold text-amber-700">
              {unavailableOrDamagedCount}
            </p>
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
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>1. Dispatch Session Setup</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Dispatching Warehouse</Label>
                <select
                  value={warehouseId}
                  onChange={(e) => {
                    setWarehouseId(e.target.value);
                    setStaged([]);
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
                <Label>Destination / Customer (optional)</Label>
                <Input
                  placeholder="e.g. City Retail Hub"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle>2. Scan Outgoing Boxes</CardTitle>
              <CardDescription>
                Only AVAILABLE boxes from {selectedWarehouseName} will be accepted.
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

        <div className="lg:col-span-5">
          <Card className="sticky top-20">
            <CardHeader>
              <CardTitle>3. Dispatch Queue ({staged.length} boxes)</CardTitle>
              <CardDescription>
                Total staged dispatch quantity: {formatQuantity(stagedQty)}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {staged.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                  Scan AVAILABLE boxes to add them to this dispatch session.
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
                <Label>Dispatch Notes (optional)</Label>
                <Input
                  placeholder="AWB, driver name, or invoice ref"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <Button
                size="lg"
                variant="destructive"
                className="w-full"
                disabled={staged.length === 0}
                onClick={() => setConfirmDialogOpen(true)}
              >
                <ClipboardCheck className="h-4 w-4" />
                Review &amp; Complete Dispatch ({staged.length})
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Confirmation Screen Before Completing Dispatch Session */}
      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Dispatch Session</DialogTitle>
            <DialogDescription>
              This will immediately deduct {staged.length} box(es) ({formatQuantity(stagedQty)}{" "}
              units) from {selectedWarehouseName} and mark them DISPATCHED.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 text-sm">
            {staged.map((item) => (
              <div key={item.boxId} className="flex items-center justify-between px-3 py-2">
                <div>
                  <span className="font-mono font-semibold text-slate-900">{item.boxNumber}</span>
                  <span className="ml-2 text-slate-600">{item.productName}</span>
                </div>
                <span className="font-medium text-slate-800">
                  {formatQuantity(item.quantity)} {item.unitOfMeasurement}
                </span>
              </div>
            ))}
          </div>

          {destination && (
            <p className="text-xs text-slate-600">
              Destination: <span className="font-semibold text-slate-900">{destination}</span>
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmDialogOpen(false)}>
              Back to Scanner
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={committing}
              onClick={handleConfirmDispatch}
            >
              {committing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUpFromLine className="h-4 w-4" />
              )}
              Confirm &amp; Dispatch Now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
