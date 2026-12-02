"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { QrScanner } from "@/components/scanner/qr-scanner";
import { BoxStatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatQuantity } from "@/lib/utils";
import type { BoxStatus } from "@prisma/client";

interface ScannedBox {
  id: string;
  boxNumber: string;
  qrToken: string;
  quantity: string;
  unitOfMeasurement: string;
  status: BoxStatus;
  productId: string;
  productName: string;
  sku: string;
  warehouseId: string;
  warehouseName: string;
  storageLocationCode: string | null;
}

export function QuickScanClient({
  canStockIn,
  canStockOut,
}: {
  canStockIn: boolean;
  canStockOut: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [processingAction, setProcessingAction] = useState(false);
  const [scannedBox, setScannedBox] = useState<ScannedBox | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  async function handleScan(code: string) {
    setLoading(true);
    setFeedback(null);
    const res = await fetch(`/api/boxes/lookup?code=${encodeURIComponent(code)}`);
    const data = await res.json();
    setLoading(false);

    if (!res.ok || !data.found) {
      setScannedBox(null);
      setFeedback({
        type: "error",
        message: data.error || `Unrecognized QR code "${code}"`,
      });
      return;
    }

    setScannedBox(data.box);
  }

  async function handleQuickReceive() {
    if (!scannedBox) return;
    setProcessingAction(true);
    setFeedback(null);

    const res = await fetch("/api/stock-in/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        warehouseId: scannedBox.warehouseId,
        completeReceipt: true,
        items: [{ boxId: scannedBox.id, idempotencyKey: crypto.randomUUID() }],
      }),
    });
    const data = await res.json();
    setProcessingAction(false);

    const outcome = data.outcomes?.[0];
    if (!res.ok || !outcome || outcome.status === "REJECTED") {
      setFeedback({
        type: "error",
        message: outcome?.reason || data.error || "Could not receive box",
      });
      return;
    }

    setScannedBox({ ...scannedBox, status: "AVAILABLE" });
    setFeedback({
      type: "success",
      message: `${scannedBox.boxNumber} received into ${scannedBox.warehouseName} (Ref: ${data.referenceNumber})`,
    });
  }

  async function handleQuickDispatch() {
    if (!scannedBox) return;
    setProcessingAction(true);
    setFeedback(null);

    const res = await fetch("/api/stock-out/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        warehouseId: scannedBox.warehouseId,
        items: [{ boxId: scannedBox.id, idempotencyKey: crypto.randomUUID() }],
      }),
    });
    const data = await res.json();
    setProcessingAction(false);

    const outcome = data.outcomes?.[0];
    if (!res.ok || !outcome || outcome.status === "REJECTED") {
      setFeedback({
        type: "error",
        message: outcome?.reason || data.error || "Could not dispatch box",
      });
      return;
    }

    setScannedBox({ ...scannedBox, status: "DISPATCHED" });
    setFeedback({
      type: "success",
      message: `${scannedBox.boxNumber} dispatched from ${scannedBox.warehouseName} (Ref: ${data.referenceNumber})`,
    });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Quick QR Scanner</h1>
        <p className="text-sm text-slate-500">
          Point your camera at any StockFlow box QR label or enter a box ID manually.
        </p>
      </div>

      <QrScanner onScan={handleScan} autoStart continuous />

      {loading && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin" />
          Looking up box in database...
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          ) : (
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          )}
          <span className="font-medium">{feedback.message}</span>
        </div>
      )}

      {scannedBox && (
        <Card className="border-slate-300 shadow-md">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-mono text-sm font-bold text-slate-500">{scannedBox.boxNumber}</p>
                <CardTitle className="mt-0.5 text-xl">{scannedBox.productName}</CardTitle>
                <CardDescription>SKU: {scannedBox.sku}</CardDescription>
              </div>
              <BoxStatusBadge status={scannedBox.status} />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Quantity</p>
                <p className="font-semibold text-slate-900">
                  {formatQuantity(scannedBox.quantity)} {scannedBox.unitOfMeasurement}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Warehouse</p>
                <p className="font-semibold text-slate-900">{scannedBox.warehouseName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Location</p>
                <p className="font-mono text-xs font-semibold text-slate-900">
                  {scannedBox.storageLocationCode || "Unassigned"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {scannedBox.status === "CREATED" && canStockIn && (
                <Button
                  size="lg"
                  variant="success"
                  className="flex-1"
                  onClick={handleQuickReceive}
                  disabled={processingAction}
                >
                  {processingAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowDownToLine className="h-4 w-4" />
                  )}
                  Confirm Stock In
                </Button>
              )}

              {scannedBox.status === "AVAILABLE" && canStockOut && (
                <Button
                  size="lg"
                  variant="destructive"
                  className="flex-1"
                  onClick={handleQuickDispatch}
                  disabled={processingAction}
                >
                  {processingAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUpFromLine className="h-4 w-4" />
                  )}
                  Confirm Dispatch
                </Button>
              )}

              <Button size="lg" variant="outline" asChild>
                <Link href={`/products/${scannedBox.productId}`}>
                  <ExternalLink className="h-4 w-4" />
                  View Product
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
