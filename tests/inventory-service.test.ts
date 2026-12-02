import { describe, it, expect, vi, beforeEach } from "vitest";

const mockTx = {
  warehouse: { findFirst: vi.fn() },
  storageLocation: { findFirst: vi.fn() },
  stockReceipt: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  stockDispatch: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  stockMovement: { findFirst: vi.fn(), create: vi.fn() },
  inventoryBox: { findFirst: vi.fn(), updateMany: vi.fn() },
};

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
    inventoryBox: { findFirst: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import {
  commitStockInBatch,
  commitStockOutBatch,
  lookupBoxByCode,
} from "@/lib/inventory-service";

describe("Inventory service atomic & tenant-isolated workflows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("enforces tenant scoping on QR lookup", async () => {
    vi.mocked(prisma.inventoryBox.findFirst).mockResolvedValue(null);
    const res = await lookupBoxByCode("biz-1", "SF-other-tenant-token");
    expect(res.found).toBe(false);
    expect(prisma.inventoryBox.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ businessId: "biz-1" }),
      })
    );
  });

  it("commits Stock-In for CREATED box and rejects already AVAILABLE box", async () => {
    mockTx.warehouse.findFirst.mockResolvedValue({ id: "wh-1", status: "ACTIVE" });
    mockTx.stockReceipt.create.mockResolvedValue({
      id: "rcv-1",
      referenceNumber: "RCV-20261202-AAA111",
      status: "PENDING",
    });
    mockTx.stockMovement.findFirst.mockResolvedValue(null);

    mockTx.inventoryBox.findFirst
      .mockResolvedValueOnce({
        id: "box-1",
        boxNumber: "BOX-00001",
        productId: "prod-1",
        status: "CREATED",
        quantity: 10,
        storageLocationId: null,
      })
      .mockResolvedValueOnce({
        id: "box-2",
        boxNumber: "BOX-00002",
        productId: "prod-1",
        status: "AVAILABLE",
        quantity: 10,
        storageLocationId: null,
      });

    mockTx.inventoryBox.updateMany.mockResolvedValueOnce({ count: 1 });
    mockTx.stockMovement.create.mockResolvedValue({ id: "mov-1" });

    const result = await commitStockInBatch({
      businessId: "biz-1",
      userId: "user-1",
      warehouseId: "wh-1",
      completeReceipt: true,
      items: [
        { boxId: "box-1", idempotencyKey: "key-1" },
        { boxId: "box-2", idempotencyKey: "key-2" },
      ],
    });

    expect(result.succeededCount).toBe(1);
    expect(result.rejectedCount).toBe(1);
    expect(result.outcomes[0]?.status).toBe("SUCCEEDED");
    expect(result.outcomes[1]?.status).toBe("REJECTED");
    expect(result.outcomes[1]?.reason).toContain("already AVAILABLE");
    expect(mockTx.stockMovement.create).toHaveBeenCalledTimes(1);
  });

  it("prevents double dispatch and replays idempotently when same idempotencyKey is retried", async () => {
    mockTx.warehouse.findFirst.mockResolvedValue({ id: "wh-1" });
    mockTx.stockDispatch.create.mockResolvedValue({
      id: "dsp-1",
      referenceNumber: "DSP-20261202-BBB222",
      status: "DRAFT",
    });

    // Item 1: idempotent replay
    mockTx.stockMovement.findFirst.mockResolvedValueOnce({
      id: "mov-existing",
      newStatus: "DISPATCHED",
      box: { boxNumber: "BOX-00001" },
    });

    // Item 2: already DISPATCHED
    mockTx.stockMovement.findFirst.mockResolvedValueOnce(null);
    mockTx.inventoryBox.findFirst.mockResolvedValueOnce({
      id: "box-2",
      boxNumber: "BOX-00002",
      warehouseId: "wh-1",
      status: "DISPATCHED",
      warehouse: { name: "Warehouse A" },
    });

    const result = await commitStockOutBatch({
      businessId: "biz-1",
      userId: "user-1",
      warehouseId: "wh-1",
      items: [
        { boxId: "box-1", idempotencyKey: "idem-replay" },
        { boxId: "box-2", idempotencyKey: "idem-new" },
      ],
    });

    expect(result.outcomes[0]?.status).toBe("IDEMPOTENT_REPLAY");
    expect(result.outcomes[1]?.status).toBe("REJECTED");
    expect(result.outcomes[1]?.reason).toContain("already DISPATCHED");
    expect(mockTx.inventoryBox.updateMany).not.toHaveBeenCalled();
  });
});
