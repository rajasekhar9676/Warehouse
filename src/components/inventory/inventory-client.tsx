"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, MapPin, AlertTriangle, RotateCcw, SlidersHorizontal, Loader2 } from "lucide-react";
import type { BoxStatus } from "@prisma/client";
import { BoxStatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime, formatQuantity } from "@/lib/utils";

export interface InventoryBoxRow {
  id: string;
  boxNumber: string;
  quantity: string;
  unitOfMeasurement: string;
  status: BoxStatus;
  warehouseId: string;
  warehouseName: string;
  storageLocationId: string | null;
  storageLocationCode: string | null;
  productId: string;
  productName: string;
  sku: string;
  updatedAt: string;
}

interface WarehouseLocationOption {
  id: string;
  warehouseId: string;
  code: string;
}

export function InventoryClient({
  initialBoxes,
  warehouses,
  locations,
  timezone,
  canDamage,
  canAdjust,
  canTransfer,
}: {
  initialBoxes: InventoryBoxRow[];
  warehouses: Array<{ id: string; name: string }>;
  locations: WarehouseLocationOption[];
  timezone: string;
  canDamage: boolean;
  canAdjust: boolean;
  canTransfer: boolean;
}) {
  const router = useRouter();
  const [boxes, setBoxes] = useState(initialBoxes);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [warehouseFilter, setWarehouseFilter] = useState<string>("");

  const [selectedBox, setSelectedBox] = useState<InventoryBoxRow | null>(null);
  const [modalMode, setModalMode] = useState<"TRANSFER" | "ADJUST" | "DAMAGE" | "RESTORE" | null>(
    null
  );
  const [targetLocationId, setTargetLocationId] = useState("");
  const [newQuantity, setNewQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return boxes.filter((b) => {
      if (statusFilter && b.status !== statusFilter) return false;
      if (warehouseFilter && b.warehouseId !== warehouseFilter) return false;
      if (!q) return true;
      return (
        b.boxNumber.toLowerCase().includes(q) ||
        b.productName.toLowerCase().includes(q) ||
        b.sku.toLowerCase().includes(q)
      );
    });
  }, [boxes, search, statusFilter, warehouseFilter]);

  const boxLocations = useMemo(
    () => (selectedBox ? locations.filter((l) => l.warehouseId === selectedBox.warehouseId) : []),
    [locations, selectedBox]
  );

  function openAction(
    box: InventoryBoxRow,
    mode: "TRANSFER" | "ADJUST" | "DAMAGE" | "RESTORE"
  ) {
    setSelectedBox(box);
    setModalMode(mode);
    setTargetLocationId(box.storageLocationId || "");
    setNewQuantity(box.quantity);
    setNotes("");
    setError(null);
  }

  async function submitAction(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBox || !modalMode) return;
    setSaving(true);
    setError(null);

    const actionMap = {
      TRANSFER: "TRANSFER_LOCATION",
      ADJUST: "ADJUST_QUANTITY",
      DAMAGE: "MARK_DAMAGED",
      RESTORE: "RESTORE_AVAILABLE",
    } as const;

    const res = await fetch(`/api/boxes/${selectedBox.id}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: actionMap[modalMode],
        storageLocationId: modalMode === "TRANSFER" ? targetLocationId || null : undefined,
        newQuantity: modalMode === "ADJUST" ? Number(newQuantity) : undefined,
        notes,
        idempotencyKey: crypto.randomUUID(),
      }),
    });
    const data = await res.json();
    setSaving(false);

    if (!res.ok) {
      setError(data.error || "Action failed");
      return;
    }

    const updatedLoc = locations.find((l) => l.id === targetLocationId);
    setBoxes((prev) =>
      prev.map((b) => {
        if (b.id !== selectedBox.id) return b;
        if (modalMode === "TRANSFER") {
          return {
            ...b,
            storageLocationId: targetLocationId || null,
            storageLocationCode: updatedLoc?.code || null,
          };
        }
        if (modalMode === "ADJUST") {
          return { ...b, quantity: String(newQuantity) };
        }
        if (modalMode === "DAMAGE") {
          return { ...b, status: "DAMAGED" };
        }
        if (modalMode === "RESTORE") {
          return { ...b, status: "AVAILABLE" };
        }
        return b;
      })
    );

    setModalMode(null);
    setSelectedBox(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Box Inventory</h1>
        <p className="text-sm text-slate-500">
          Inspect physical boxes, transfer storage locations, and manage damaged or corrected units.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search Box ID, product name, or SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="AVAILABLE">Available</option>
              <option value="CREATED">Created (Pending In)</option>
              <option value="DISPATCHED">Dispatched</option>
              <option value="DAMAGED">Damaged</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </CardHeader>

        <CardContent>
          {filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              No physical boxes match the selected filters.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3 pr-4 font-semibold">Box ID</th>
                    <th className="py-3 pr-4 font-semibold">Product</th>
                    <th className="py-3 pr-4 font-semibold">Quantity</th>
                    <th className="py-3 pr-4 font-semibold">Status</th>
                    <th className="py-3 pr-4 font-semibold">Warehouse</th>
                    <th className="py-3 pr-4 font-semibold">Location</th>
                    <th className="py-3 pr-4 font-semibold">Updated</th>
                    <th className="py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((box) => (
                    <tr key={box.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-4 font-mono font-semibold text-slate-900">
                        {box.boxNumber}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">{box.productName}</p>
                        <p className="font-mono text-xs text-slate-500">{box.sku}</p>
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        {formatQuantity(box.quantity)} {box.unitOfMeasurement}
                      </td>
                      <td className="py-3 pr-4">
                        <BoxStatusBadge status={box.status} />
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{box.warehouseName}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                        {box.storageLocationCode || "—"}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-500">
                        {formatDateTime(box.updatedAt, timezone)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canTransfer && box.status === "AVAILABLE" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openAction(box, "TRANSFER")}
                              title="Transfer storage location"
                            >
                              <MapPin className="h-4 w-4 text-slate-600" />
                            </Button>
                          )}
                          {canAdjust && (box.status === "AVAILABLE" || box.status === "CREATED") && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openAction(box, "ADJUST")}
                              title="Adjust quantity"
                            >
                              <SlidersHorizontal className="h-4 w-4 text-slate-600" />
                            </Button>
                          )}
                          {canDamage && (box.status === "AVAILABLE" || box.status === "CREATED") && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openAction(box, "DAMAGE")}
                              title="Mark damaged"
                            >
                              <AlertTriangle className="h-4 w-4 text-red-600" />
                            </Button>
                          )}
                          {canAdjust &&
                            (box.status === "DAMAGED" || box.status === "DISPATCHED") && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openAction(box, "RESTORE")}
                                title="Authorized restoration / reversal"
                              >
                                <RotateCcw className="h-4 w-4 text-amber-600" />
                              </Button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(modalMode)} onOpenChange={(open) => !open && setModalMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {modalMode === "TRANSFER" && `Transfer Location · ${selectedBox?.boxNumber}`}
              {modalMode === "ADJUST" && `Adjust Quantity · ${selectedBox?.boxNumber}`}
              {modalMode === "DAMAGE" && `Mark Box Damaged · ${selectedBox?.boxNumber}`}
              {modalMode === "RESTORE" && `Restore to Available · ${selectedBox?.boxNumber}`}
            </DialogTitle>
            <DialogDescription>
              Every change creates an immutable StockMovement record in the audit history.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submitAction} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            {modalMode === "TRANSFER" && (
              <div className="space-y-1.5">
                <Label>Destination Location ({selectedBox?.warehouseName})</Label>
                <select
                  value={targetLocationId}
                  onChange={(e) => setTargetLocationId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">Unassigned</option>
                  {boxLocations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {modalMode === "ADJUST" && (
              <div className="space-y-1.5">
                <Label>New Quantity ({selectedBox?.unitOfMeasurement})</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={newQuantity}
                  onChange={(e) => setNewQuantity(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Reason / Notes</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reason for this inventory operation"
                required={modalMode !== "TRANSFER"}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalMode(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={modalMode === "DAMAGE" ? "destructive" : "default"}
                disabled={saving}
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm Operation
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
