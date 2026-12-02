"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Warehouse as WarehouseIcon, MapPin, Plus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface WarehouseRow {
  id: string;
  name: string;
  code: string;
  address: string;
  contactPerson: string;
  contactPhone: string | null;
  status: "ACTIVE" | "INACTIVE";
  availableBoxes: number;
  storageLocations: Array<{
    id: string;
    zone: string;
    rack: string;
    shelf: string;
    bin: string | null;
    code: string;
  }>;
}

export function WarehousesClient({
  initialWarehouses,
  canManageWarehouses,
  canManageLocations,
}: {
  initialWarehouses: WarehouseRow[];
  canManageWarehouses: boolean;
  canManageLocations: boolean;
}) {
  const router = useRouter();
  const [warehouses, setWarehouses] = useState(initialWarehouses);
  const [whDialogOpen, setWhDialogOpen] = useState(false);
  const [locDialogOpen, setLocDialogOpen] = useState(false);
  const [selectedWhId, setSelectedWhId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Warehouse form
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  // Location form
  const [zone, setZone] = useState("Zone A");
  const [rack, setRack] = useState("Rack 01");
  const [shelf, setShelf] = useState("Shelf 01");
  const [bin, setBin] = useState("");

  async function handleCreateWarehouse(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await fetch("/api/warehouses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, code, address, contactPerson, contactPhone, status: "ACTIVE" }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error || "Failed to create warehouse");
      return;
    }
    setWarehouses((prev) => [
      ...prev,
      { ...data.warehouse, availableBoxes: 0, storageLocations: [] },
    ]);
    setWhDialogOpen(false);
    setName("");
    setCode("");
    setAddress("");
    setContactPerson("");
    setContactPhone("");
    router.refresh();
  }

  async function handleCreateLocation(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await fetch("/api/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ warehouseId: selectedWhId, zone, rack, shelf, bin }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error || "Failed to add storage location");
      return;
    }
    setWarehouses((prev) =>
      prev.map((w) =>
        w.id === selectedWhId
          ? { ...w, storageLocations: [...w.storageLocations, data.location] }
          : w
      )
    );
    setLocDialogOpen(false);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Warehouses &amp; Storage Locations
          </h1>
          <p className="text-sm text-slate-500">
            Configure physical godowns and Zone → Rack → Shelf → Bin locations.
          </p>
        </div>
        {canManageWarehouses && (
          <Button
            onClick={() => {
              setError(null);
              setWhDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Warehouse
          </Button>
        )}
      </div>

      {warehouses.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <WarehouseIcon className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 font-medium text-slate-700">No warehouses created yet</p>
            <p className="mt-1 text-sm text-slate-500">
              Create your first warehouse to begin receiving and storing QR-labeled boxes.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {warehouses.map((wh) => (
            <Card key={wh.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle>{wh.name}</CardTitle>
                    <Badge variant="default" className="font-mono">
                      {wh.code}
                    </Badge>
                    <Badge variant={wh.status === "ACTIVE" ? "success" : "muted"}>
                      {wh.status}
                    </Badge>
                  </div>
                  <CardDescription className="mt-1">{wh.address}</CardDescription>
                  <p className="mt-1 text-xs text-slate-500">
                    Contact: {wh.contactPerson}
                    {wh.contactPhone ? ` · ${wh.contactPhone}` : ""}
                  </p>
                </div>
                <Badge variant="success">{wh.availableBoxes} available boxes</Badge>
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    Storage Locations ({wh.storageLocations.length})
                  </h4>
                  {canManageLocations && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedWhId(wh.id);
                        setError(null);
                        setLocDialogOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Location
                    </Button>
                  )}
                </div>

                {wh.storageLocations.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 py-4 text-center text-xs text-slate-500">
                    No racks or bins defined in this warehouse yet.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {wh.storageLocations.map((loc) => (
                      <div
                        key={loc.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                      >
                        <p className="font-mono font-semibold text-slate-800">{loc.code}</p>
                        <p className="text-[11px] text-slate-500">
                          {loc.zone} → {loc.rack} → {loc.shelf}
                          {loc.bin ? ` → ${loc.bin}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* New Warehouse Dialog */}
      <Dialog open={whDialogOpen} onOpenChange={setWhDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Warehouse</DialogTitle>
            <DialogDescription>Register a physical warehouse or godown location.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateWarehouse} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Warehouse Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Warehouse C"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Short Code</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="WH-C"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Contact Person</Label>
                <Input
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Contact Phone</Label>
                <Input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setWhDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Warehouse
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Storage Location Dialog */}
      <Dialog open={locDialogOpen} onOpenChange={setLocDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Storage Location</DialogTitle>
            <DialogDescription>
              Define Zone → Rack → Shelf → Bin hierarchy (e.g. Zone A / Rack 02 / Shelf 03).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateLocation} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Zone</Label>
                <Input value={zone} onChange={(e) => setZone(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Rack</Label>
                <Input value={rack} onChange={(e) => setRack(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Shelf</Label>
                <Input value={shelf} onChange={(e) => setShelf(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Bin (optional)</Label>
                <Input value={bin} onChange={(e) => setBin(e.target.value)} placeholder="Bin 01" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLocDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Add Location
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
