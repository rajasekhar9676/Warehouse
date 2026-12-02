"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { jsPDF } from "jspdf";
import { QrCode, Printer, FileDown, Loader2, Eye } from "lucide-react";
import { formatQuantity } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BoxStatusBadge } from "@/components/ui/status-badge";

export interface QrBoxRecord {
  id: string;
  boxNumber: string;
  qrToken: string;
  quantity: string;
  unitOfMeasurement: string;
  status: "CREATED" | "AVAILABLE" | "DISPATCHED" | "DAMAGED" | "INACTIVE";
  productName: string;
  sku: string;
  warehouseName: string;
}

interface Props {
  products: Array<{ id: string; name: string; sku: string; unitOfMeasurement: string; defaultWarehouseId: string | null }>;
  warehouses: Array<{ id: string; name: string; storageLocations: Array<{ id: string; code: string }> }>;
  recentBoxes: QrBoxRecord[];
  initialProductId?: string;
}

export function QrLabelsClient({ products, warehouses, recentBoxes, initialProductId }: Props) {
  const router = useRouter();
  const [productId, setProductId] = useState(initialProductId || products[0]?.id || "");
  const [warehouseId, setWarehouseId] = useState(() => {
    const prod = products.find((p) => p.id === (initialProductId || products[0]?.id));
    return prod?.defaultWarehouseId || warehouses[0]?.id || "";
  });
  const [storageLocationId, setStorageLocationId] = useState("");
  const [quantityPerBox, setQuantityPerBox] = useState("10");
  const [boxCount, setBoxCount] = useState("6");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [labelBoxes, setLabelBoxes] = useState<QrBoxRecord[]>(recentBoxes.slice(0, 12));
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [showPreview, setShowPreview] = useState(true);

  const selectedProduct = products.find((p) => p.id === productId);
  const selectedWarehouse = warehouses.find((w) => w.id === warehouseId);

  const locationsForWarehouse = useMemo(
    () => selectedWarehouse?.storageLocations ?? [],
    [selectedWarehouse]
  );

  // Render QR PNG data URLs for all visible labelBoxes
  useEffect(() => {
    let active = true;
    async function renderAll() {
      const entries: Record<string, string> = {};
      for (const box of labelBoxes) {
        entries[box.id] = await QRCode.toDataURL(box.qrToken, {
          width: 240,
          margin: 1,
          errorCorrectionLevel: "M",
        });
      }
      if (active) setQrImages(entries);
    }
    if (labelBoxes.length > 0) renderAll();
    return () => {
      active = false;
    };
  }, [labelBoxes]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setGenerating(true);

    const res = await fetch("/api/boxes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId,
        warehouseId,
        storageLocationId: storageLocationId || null,
        quantityPerBox: Number(quantityPerBox),
        boxCount: Number(boxCount),
      }),
    });
    const data = await res.json();
    setGenerating(false);

    if (!res.ok) {
      setError(data.error || "Failed to generate QR boxes");
      return;
    }

    const mapped: QrBoxRecord[] = (data.boxes || []).map(
      (b: {
        id: string;
        boxNumber: string;
        qrToken: string;
        quantity: string | number;
        unitOfMeasurement: string;
        status: QrBoxRecord["status"];
        product: { name: string; sku: string };
        warehouse: { name: string };
      }) => ({
        id: b.id,
        boxNumber: b.boxNumber,
        qrToken: b.qrToken,
        quantity: String(b.quantity),
        unitOfMeasurement: b.unitOfMeasurement,
        status: b.status,
        productName: b.product.name,
        sku: b.product.sku,
        warehouseName: b.warehouse.name,
      })
    );

    setLabelBoxes(mapped);
    setShowPreview(true);
    router.refresh();
  }

  async function handleDownloadPdf() {
    if (labelBoxes.length === 0) return;

    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const cols = 3;
    const rows = 5;
    const marginX = 10;
    const marginY = 10;
    const gapX = 5;
    const gapY = 5;
    const cardW = (210 - marginX * 2 - gapX * (cols - 1)) / cols; // ~60mm
    const cardH = (297 - marginY * 2 - gapY * (rows - 1)) / rows; // ~51mm

    for (let idx = 0; idx < labelBoxes.length; idx++) {
      const box = labelBoxes[idx]!;
      const pageSlot = idx % (cols * rows);
      if (idx > 0 && pageSlot === 0) {
        doc.addPage();
      }

      const col = pageSlot % cols;
      const row = Math.floor(pageSlot / cols);
      const x = marginX + col * (cardW + gapX);
      const y = marginY + row * (cardH + gapY);

      const dataUrl =
        qrImages[box.id] ||
        (await QRCode.toDataURL(box.qrToken, { width: 240, margin: 1 }));

      // Border
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(x, y, cardW, cardH, 2, 2);

      // QR Code on left
      doc.addImage(dataUrl, "PNG", x + 3, y + 8, 24, 24);

      // Text details on right
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(box.boxNumber, x + 29, y + 11);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      const titleLines = doc.splitTextToSize(box.productName, cardW - 32);
      doc.text(titleLines.slice(0, 2), x + 29, y + 16);

      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(`SKU: ${box.sku}`, x + 29, y + 26);
      doc.text(`Qty: ${formatQuantity(box.quantity)} ${box.unitOfMeasurement}`, x + 29, y + 31);

      doc.setFontSize(6);
      doc.text("STOCKFLOW QR", x + 3, y + cardH - 4);
    }

    doc.save(`stockflow-qr-labels-${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            QR Code Label Generator
          </h1>
          <p className="text-sm text-slate-500">
            Generate unique physical box records with opaque QR tokens and print A4 label sheets.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setShowPreview((v) => !v)}>
            <Eye className="h-4 w-4" />
            {showPreview ? "Hide Preview" : "Preview Labels"}
          </Button>
          <Button variant="outline" onClick={() => window.print()} disabled={labelBoxes.length === 0}>
            <Printer className="h-4 w-4" />
            Print A4 Sheet
          </Button>
          <Button onClick={handleDownloadPdf} disabled={labelBoxes.length === 0}>
            <FileDown className="h-4 w-4" />
            Download PDF
          </Button>
        </div>
      </div>

      <Card className="no-print">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-slate-700" />
            Generate Box Batch
          </CardTitle>
          <CardDescription>
            Each generated box starts in CREATED status until scanned at Stock In.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {products.length === 0 || warehouses.length === 0 ? (
            <p className="text-sm text-amber-700">
              Create at least one product and one active warehouse before generating QR labels.
            </p>
          ) : (
            <form onSubmit={handleGenerate} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {error && (
                <div className="sm:col-span-2 lg:col-span-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div className="space-y-1.5 lg:col-span-2">
                <Label>Product</Label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  required
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label>Warehouse</Label>
                <select
                  value={warehouseId}
                  onChange={(e) => {
                    setWarehouseId(e.target.value);
                    setStorageLocationId("");
                  }}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  required
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label>
                  Qty / Box {selectedProduct ? `(${selectedProduct.unitOfMeasurement})` : ""}
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={quantityPerBox}
                  onChange={(e) => setQuantityPerBox(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Number of Boxes</Label>
                <Input
                  type="number"
                  min={1}
                  max={200}
                  value={boxCount}
                  onChange={(e) => setBoxCount(e.target.value)}
                  required
                />
              </div>

              {locationsForWarehouse.length > 0 && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Default Storage Location (optional)</Label>
                  <select
                    value={storageLocationId}
                    onChange={(e) => setStorageLocationId(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="">Assign later</option>
                    {locationsForWarehouse.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-end lg:col-span-5">
                <Button type="submit" disabled={generating}>
                  {generating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Generate {boxCount || 0} QR Label{Number(boxCount) === 1 ? "" : "s"}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Printable Label Preview Sheet */}
      {showPreview && (
        <div className="space-y-3">
          <div className="no-print flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
              Label Sheet Preview ({labelBoxes.length} boxes)
            </h2>
          </div>

          {labelBoxes.length === 0 ? (
            <Card className="no-print">
              <CardContent className="py-10 text-center text-sm text-slate-500">
                Generate a batch above to preview and print QR labels.
              </CardContent>
            </Card>
          ) : (
            <div className="qr-print-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {labelBoxes.map((box) => (
                <div
                  key={box.id}
                  className="qr-label-card flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-white p-1">
                    {qrImages[box.id] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={qrImages[box.id]}
                        alt={`QR for ${box.boxNumber}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                        QR
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {box.boxNumber}
                      </span>
                      <span className="no-print">
                        <BoxStatusBadge status={box.status} />
                      </span>
                    </div>
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {box.productName}
                    </p>
                    <p className="font-mono text-xs text-slate-500">SKU: {box.sku}</p>
                    <p className="text-xs font-medium text-slate-700">
                      Qty: {formatQuantity(box.quantity)} {box.unitOfMeasurement}
                    </p>
                    <p className="truncate text-[10px] text-slate-400">{box.warehouseName}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
