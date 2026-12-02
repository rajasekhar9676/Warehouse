"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search, Pencil, Package, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ProductRow {
  id: string;
  name: string;
  sku: string;
  description: string | null;
  unitOfMeasurement: string;
  lowStockThreshold: number;
  isActive: boolean;
  categoryId: string | null;
  defaultWarehouseId: string | null;
  category: { id: string; name: string } | null;
  defaultWarehouse: { id: string; name: string } | null;
  availableBoxes: number;
}

interface Props {
  initialProducts: ProductRow[];
  categories: Array<{ id: string; name: string }>;
  warehouses: Array<{ id: string; name: string }>;
  canEdit: boolean;
}

export function ProductsClient({ initialProducts, categories, warehouses, canEdit }: Props) {
  const router = useRouter();
  const [products, setProducts] = useState<ProductRow[]>(initialProducts);
  const [catList, setCatList] = useState(categories);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [defaultWarehouseId, setDefaultWarehouseId] = useState("");
  const [unitOfMeasurement, setUnitOfMeasurement] = useState("pcs");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [newCategoryName, setNewCategoryName] = useState("");
  const [addingCat, setAddingCat] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter && p.categoryId !== categoryFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    });
  }, [products, search, categoryFilter]);

  function openCreate() {
    setEditing(null);
    setName("");
    setSku("");
    setCategoryId("");
    setDefaultWarehouseId(warehouses[0]?.id || "");
    setUnitOfMeasurement("pcs");
    setLowStockThreshold("5");
    setDescription("");
    setIsActive(true);
    setError(null);
    setDialogOpen(true);
  }

  function openEdit(p: ProductRow) {
    setEditing(p);
    setName(p.name);
    setSku(p.sku);
    setCategoryId(p.categoryId || "");
    setDefaultWarehouseId(p.defaultWarehouseId || "");
    setUnitOfMeasurement(p.unitOfMeasurement);
    setLowStockThreshold(String(p.lowStockThreshold));
    setDescription(p.description || "");
    setIsActive(p.isActive);
    setError(null);
    setDialogOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      name,
      sku,
      categoryId: categoryId || null,
      defaultWarehouseId: defaultWarehouseId || null,
      unitOfMeasurement,
      lowStockThreshold: Number(lowStockThreshold),
      description,
      isActive,
    };

    const url = editing ? `/api/products/${editing.id}` : "/api/products";
    const method = editing ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSaving(false);

    if (!res.ok) {
      setError(data.error || "Failed to save product");
      return;
    }

    const mapped: ProductRow = {
      ...data.product,
      availableBoxes: data.product._count?.boxes ?? editing?.availableBoxes ?? 0,
    };

    if (editing) {
      setProducts((prev) => prev.map((item) => (item.id === mapped.id ? mapped : item)));
    } else {
      setProducts((prev) => [mapped, ...prev]);
    }
    setDialogOpen(false);
    router.refresh();
  }

  async function handleQuickCategory() {
    if (!newCategoryName.trim()) return;
    setAddingCat(true);
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCategoryName.trim() }),
    });
    const data = await res.json();
    setAddingCat(false);
    if (res.ok && data.category) {
      setCatList((prev) => [...prev, data.category]);
      setCategoryId(data.category.id);
      setNewCategoryName("");
    } else {
      setError(data.error || "Could not create category");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Products</h1>
          <p className="text-sm text-slate-500">
            Manage catalog SKUs and inspect physical QR-tracked boxes per product.
          </p>
        </div>
        {canEdit && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Product
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search by product name or SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 sm:w-56"
            >
              <option value="">All Categories</option>
              {catList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Package className="h-10 w-10 text-slate-300" />
              <p className="mt-3 font-medium text-slate-700">No products found</p>
              <p className="mt-1 text-sm text-slate-500">
                Create a product to start generating unique box QR labels.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3 pr-4 font-semibold">Product</th>
                    <th className="py-3 pr-4 font-semibold">SKU</th>
                    <th className="py-3 pr-4 font-semibold">Category</th>
                    <th className="py-3 pr-4 font-semibold">Unit</th>
                    <th className="py-3 pr-4 font-semibold">Available Boxes</th>
                    <th className="py-3 pr-4 font-semibold">Threshold</th>
                    <th className="py-3 pr-4 font-semibold">Status</th>
                    <th className="py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((p) => {
                    const isLow = p.isActive && p.availableBoxes <= p.lowStockThreshold;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="py-3 pr-4">
                          <Link
                            href={`/products/${p.id}`}
                            className="font-semibold text-slate-900 hover:underline"
                          >
                            {p.name}
                          </Link>
                          {p.defaultWarehouse && (
                            <p className="text-xs text-slate-500">Default: {p.defaultWarehouse.name}</p>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-700">{p.sku}</td>
                        <td className="py-3 pr-4 text-slate-600">{p.category?.name || "—"}</td>
                        <td className="py-3 pr-4 text-slate-600">{p.unitOfMeasurement}</td>
                        <td className="py-3 pr-4">
                          <Badge variant={isLow ? "warning" : "success"}>
                            {p.availableBoxes} boxes
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 text-slate-600">{p.lowStockThreshold} boxes</td>
                        <td className="py-3 pr-4">
                          <Badge variant={p.isActive ? "success" : "muted"}>
                            {p.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button variant="ghost" size="sm" asChild>
                              <Link href={`/products/${p.id}`}>
                                <ExternalLink className="h-4 w-4" />
                                Boxes
                              </Link>
                            </Button>
                            {canEdit && (
                              <Button variant="ghost" size="sm" onClick={() => openEdit(p)}>
                                <Pencil className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Product" : "Add New Product"}</DialogTitle>
            <DialogDescription>
              Products define SKUs, units, and low-stock box thresholds. Physical boxes inherit these fields.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prod-name">Product Name</Label>
                <Input
                  id="prod-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="A4 Paper 80GSM"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-sku">SKU</Label>
                <Input
                  id="prod-sku"
                  value={sku}
                  onChange={(e) => setSku(e.target.value.toUpperCase())}
                  placeholder="PAP-001"
                  required
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prod-category">Category</Label>
                <select
                  id="prod-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">Uncategorized</option>
                  {catList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1.5 pt-1">
                  <Input
                    placeholder="New category..."
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    className="h-8 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleQuickCategory}
                    disabled={addingCat}
                  >
                    Add
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-wh">Default Warehouse</Label>
                <select
                  id="prod-wh"
                  value={defaultWarehouseId}
                  onChange={(e) => setDefaultWarehouseId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">None</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prod-unit">Unit of Measurement</Label>
                <Input
                  id="prod-unit"
                  value={unitOfMeasurement}
                  onChange={(e) => setUnitOfMeasurement(e.target.value)}
                  placeholder="packs, pcs, rolls, kg"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-threshold">Low-Stock Threshold (boxes)</Label>
                <Input
                  id="prod-threshold"
                  type="number"
                  min={0}
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-desc">Description</Label>
              <Textarea
                id="prod-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional packaging or specification notes"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Product is active
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? "Save Changes" : "Create Product"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
