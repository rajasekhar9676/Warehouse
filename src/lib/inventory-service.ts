import crypto from "node:crypto";
import type { BoxStatus, MovementType, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatBoxNumber } from "@/lib/utils";
import { hasPermission } from "@/lib/rbac";

/**
 * Generates an opaque, unpredictable QR token with 192 bits of entropy.
 * Contains zero business IDs, product SKUs, or quantities.
 */
export function createOpaqueQrToken(): string {
  return `SF-${crypto.randomBytes(24).toString("base64url")}`;
}

export interface ScanLookupResult {
  found: boolean;
  box?: {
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
    storageLocationId: string | null;
    storageLocationCode: string | null;
    receivedAt: string | null;
    dispatchedAt: string | null;
    createdAt: string;
  };
}

export async function lookupBoxByCode(businessId: string, rawCode: string): Promise<ScanLookupResult> {
  const code = rawCode.trim();
  if (!code) return { found: false };

  // Strict tenant isolation: always filter by businessId
  const box = await prisma.inventoryBox.findFirst({
    where: {
      businessId,
      OR: [{ qrToken: code }, { boxNumber: code.toUpperCase() }],
    },
    include: {
      product: { select: { id: true, name: true, sku: true } },
      warehouse: { select: { id: true, name: true } },
      storageLocation: { select: { id: true, code: true } },
    },
  });

  if (!box) return { found: false };

  return {
    found: true,
    box: {
      id: box.id,
      boxNumber: box.boxNumber,
      qrToken: box.qrToken,
      quantity: box.quantity.toString(),
      unitOfMeasurement: box.unitOfMeasurement,
      status: box.status,
      productId: box.product.id,
      productName: box.product.name,
      sku: box.product.sku,
      warehouseId: box.warehouse.id,
      warehouseName: box.warehouse.name,
      storageLocationId: box.storageLocation?.id ?? null,
      storageLocationCode: box.storageLocation?.code ?? null,
      receivedAt: box.receivedAt?.toISOString() ?? null,
      dispatchedAt: box.dispatchedAt?.toISOString() ?? null,
      createdAt: box.createdAt.toISOString(),
    },
  };
}

export async function generateBoxBatch(params: {
  businessId: string;
  userId: string;
  productId: string;
  warehouseId: string;
  storageLocationId?: string | null;
  quantityPerBox: number;
  boxCount: number;
}) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({
      where: { id: params.productId, businessId: params.businessId },
    });
    if (!product) {
      throw new Error("Product not found in your business");
    }

    const warehouse = await tx.warehouse.findFirst({
      where: { id: params.warehouseId, businessId: params.businessId },
    });
    if (!warehouse) {
      throw new Error("Warehouse not found in your business");
    }

    if (params.storageLocationId) {
      const loc = await tx.storageLocation.findFirst({
        where: {
          id: params.storageLocationId,
          businessId: params.businessId,
          warehouseId: params.warehouseId,
        },
      });
      if (!loc) {
        throw new Error("Storage location does not belong to the selected warehouse");
      }
    }

    // Ensure sequence row exists, then atomically increment and read range
    await tx.boxSequence.upsert({
      where: {
        businessId_prefix: {
          businessId: params.businessId,
          prefix: "BOX",
        },
      },
      create: {
        businessId: params.businessId,
        prefix: "BOX",
        nextNumber: 1,
      },
      update: {},
    });

    // Lock the sequence row with FOR UPDATE or atomic increment
    const seqRow = await tx.boxSequence.findUniqueOrThrow({
      where: {
        businessId_prefix: {
          businessId: params.businessId,
          prefix: "BOX",
        },
      },
    });

    const startNumber = seqRow.nextNumber;
    const updatedSeq = await tx.boxSequence.updateMany({
      where: {
        id: seqRow.id,
        nextNumber: startNumber,
      },
      data: {
        nextNumber: startNumber + params.boxCount,
      },
    });

    if (updatedSeq.count === 0) {
      throw new Error("Concurrent box sequence conflict, please retry");
    }

    const createdBoxes = [];
    for (let i = 0; i < params.boxCount; i++) {
      const boxNumber = formatBoxNumber(startNumber + i, "BOX");
      const qrToken = createOpaqueQrToken();

      const box = await tx.inventoryBox.create({
        data: {
          businessId: params.businessId,
          productId: product.id,
          warehouseId: warehouse.id,
          storageLocationId: params.storageLocationId || null,
          boxNumber,
          qrToken,
          quantity: params.quantityPerBox,
          unitOfMeasurement: product.unitOfMeasurement,
          status: "CREATED",
        },
        include: {
          product: { select: { name: true, sku: true } },
          warehouse: { select: { name: true, code: true } },
        },
      });

      createdBoxes.push(box);
    }

    await tx.auditLog.create({
      data: {
        businessId: params.businessId,
        userId: params.userId,
        action: "BOX_BATCH_GENERATED",
        entityType: "Product",
        entityId: product.id,
        metadata: {
          boxCount: params.boxCount,
          quantityPerBox: params.quantityPerBox,
          firstBox: createdBoxes[0]?.boxNumber,
          lastBox: createdBoxes[createdBoxes.length - 1]?.boxNumber,
        },
      },
    });

    return createdBoxes;
  });
}

export interface BatchItemOutcome {
  boxId: string;
  boxNumber?: string;
  status: "SUCCEEDED" | "IDEMPOTENT_REPLAY" | "REJECTED";
  reason?: string;
  newStatus?: BoxStatus;
}

export async function commitStockInBatch(params: {
  businessId: string;
  userId: string;
  warehouseId: string;
  receiptId?: string | null;
  storageLocationId?: string | null;
  completeReceipt: boolean;
  notes?: string;
  items: Array<{ boxId: string; idempotencyKey: string }>;
}): Promise<{
  receiptId: string;
  referenceNumber: string;
  outcomes: BatchItemOutcome[];
  succeededCount: number;
  rejectedCount: number;
}> {
  return prisma.$transaction(async (tx) => {
    const warehouse = await tx.warehouse.findFirst({
      where: { id: params.warehouseId, businessId: params.businessId, status: "ACTIVE" },
    });
    if (!warehouse) {
      throw new Error("Active warehouse not found");
    }

    if (params.storageLocationId) {
      const loc = await tx.storageLocation.findFirst({
        where: {
          id: params.storageLocationId,
          businessId: params.businessId,
          warehouseId: params.warehouseId,
        },
      });
      if (!loc) {
        throw new Error("Selected storage location does not belong to this warehouse");
      }
    }

    let receipt = params.receiptId
      ? await tx.stockReceipt.findFirst({
          where: { id: params.receiptId, businessId: params.businessId },
        })
      : null;

    if (params.receiptId && !receipt) {
      throw new Error("Selected stock receipt not found");
    }
    if (receipt && receipt.status !== "PENDING") {
      throw new Error(`Receipt ${receipt.referenceNumber} is already ${receipt.status.toLowerCase()}`);
    }

    if (!receipt) {
      const refNum = `RCV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
        .randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;
      receipt = await tx.stockReceipt.create({
        data: {
          businessId: params.businessId,
          warehouseId: params.warehouseId,
          createdById: params.userId,
          referenceNumber: refNum,
          notes: params.notes || null,
          status: "PENDING",
        },
      });
    }

    const outcomes: BatchItemOutcome[] = [];
    let succeededCount = 0;
    let rejectedCount = 0;

    for (const item of params.items) {
      // 1. Idempotency check
      const existingMovement = await tx.stockMovement.findFirst({
        where: {
          businessId: params.businessId,
          idempotencyKey: item.idempotencyKey,
        },
        include: { box: { select: { boxNumber: true } } },
      });

      if (existingMovement) {
        outcomes.push({
          boxId: item.boxId,
          boxNumber: existingMovement.box.boxNumber,
          status: "IDEMPOTENT_REPLAY",
          newStatus: existingMovement.newStatus,
        });
        succeededCount++;
        continue;
      }

      // 2. Inspect box in tenant scope
      const box = await tx.inventoryBox.findFirst({
        where: { id: item.boxId, businessId: params.businessId },
      });

      if (!box) {
        outcomes.push({
          boxId: item.boxId,
          status: "REJECTED",
          reason: "Box does not exist in this business",
        });
        rejectedCount++;
        continue;
      }

      if (box.status !== "CREATED") {
        outcomes.push({
          boxId: box.id,
          boxNumber: box.boxNumber,
          status: "REJECTED",
          reason:
            box.status === "AVAILABLE"
              ? "Box is already AVAILABLE in stock"
              : `Box status is ${box.status} and cannot be received`,
        });
        rejectedCount++;
        continue;
      }

      // 3. Atomic conditional status update (prevents double receive under concurrent requests)
      const now = new Date();
      const updated = await tx.inventoryBox.updateMany({
        where: {
          id: box.id,
          businessId: params.businessId,
          status: "CREATED",
        },
        data: {
          status: "AVAILABLE",
          warehouseId: params.warehouseId,
          storageLocationId: params.storageLocationId ?? box.storageLocationId,
          receiptId: receipt.id,
          receivedAt: now,
        },
      });

      if (updated.count === 0) {
        outcomes.push({
          boxId: box.id,
          boxNumber: box.boxNumber,
          status: "REJECTED",
          reason: "Concurrent update prevented duplicate stock-in",
        });
        rejectedCount++;
        continue;
      }

      await tx.stockMovement.create({
        data: {
          businessId: params.businessId,
          boxId: box.id,
          productId: box.productId,
          warehouseId: params.warehouseId,
          storageLocationId: params.storageLocationId ?? box.storageLocationId,
          receiptId: receipt.id,
          performedById: params.userId,
          movementType: "STOCK_IN",
          previousStatus: "CREATED",
          newStatus: "AVAILABLE",
          quantity: box.quantity,
          referenceNumber: receipt.referenceNumber,
          idempotencyKey: item.idempotencyKey,
          notes: params.notes || null,
        },
      });

      outcomes.push({
        boxId: box.id,
        boxNumber: box.boxNumber,
        status: "SUCCEEDED",
        newStatus: "AVAILABLE",
      });
      succeededCount++;
    }

    if (params.completeReceipt && succeededCount > 0) {
      await tx.stockReceipt.update({
        where: { id: receipt.id },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
        },
      });
    }

    return {
      receiptId: receipt.id,
      referenceNumber: receipt.referenceNumber,
      outcomes,
      succeededCount,
      rejectedCount,
    };
  });
}

export async function commitStockOutBatch(params: {
  businessId: string;
  userId: string;
  warehouseId: string;
  dispatchId?: string | null;
  destination?: string;
  notes?: string;
  items: Array<{ boxId: string; idempotencyKey: string }>;
}): Promise<{
  dispatchId: string;
  referenceNumber: string;
  outcomes: BatchItemOutcome[];
  succeededCount: number;
  rejectedCount: number;
}> {
  return prisma.$transaction(async (tx) => {
    const warehouse = await tx.warehouse.findFirst({
      where: { id: params.warehouseId, businessId: params.businessId },
    });
    if (!warehouse) {
      throw new Error("Warehouse not found");
    }

    let dispatch = params.dispatchId
      ? await tx.stockDispatch.findFirst({
          where: { id: params.dispatchId, businessId: params.businessId },
        })
      : null;

    if (params.dispatchId && !dispatch) {
      throw new Error("Dispatch session not found");
    }
    if (dispatch && dispatch.status !== "DRAFT") {
      throw new Error(`Dispatch ${dispatch.referenceNumber} is already ${dispatch.status.toLowerCase()}`);
    }

    if (!dispatch) {
      const refNum = `DSP-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
        .randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;
      dispatch = await tx.stockDispatch.create({
        data: {
          businessId: params.businessId,
          warehouseId: params.warehouseId,
          createdById: params.userId,
          referenceNumber: refNum,
          destination: params.destination || null,
          notes: params.notes || null,
          status: "DRAFT",
        },
      });
    }

    const outcomes: BatchItemOutcome[] = [];
    let succeededCount = 0;
    let rejectedCount = 0;

    for (const item of params.items) {
      const existingMovement = await tx.stockMovement.findFirst({
        where: {
          businessId: params.businessId,
          idempotencyKey: item.idempotencyKey,
        },
        include: { box: { select: { boxNumber: true } } },
      });

      if (existingMovement) {
        outcomes.push({
          boxId: item.boxId,
          boxNumber: existingMovement.box.boxNumber,
          status: "IDEMPOTENT_REPLAY",
          newStatus: existingMovement.newStatus,
        });
        succeededCount++;
        continue;
      }

      const box = await tx.inventoryBox.findFirst({
        where: { id: item.boxId, businessId: params.businessId },
        include: { warehouse: { select: { name: true } } },
      });

      if (!box) {
        outcomes.push({
          boxId: item.boxId,
          status: "REJECTED",
          reason: "Box does not exist in this business",
        });
        rejectedCount++;
        continue;
      }

      if (box.warehouseId !== params.warehouseId) {
        outcomes.push({
          boxId: box.id,
          boxNumber: box.boxNumber,
          status: "REJECTED",
          reason: `Box belongs to ${box.warehouse.name}, not the selected warehouse`,
        });
        rejectedCount++;
        continue;
      }

      if (box.status !== "AVAILABLE") {
        outcomes.push({
          boxId: box.id,
          boxNumber: box.boxNumber,
          status: "REJECTED",
          reason:
            box.status === "DISPATCHED"
              ? "Box was already DISPATCHED"
              : box.status === "DAMAGED"
              ? "Box is marked DAMAGED and cannot be dispatched"
              : box.status === "CREATED"
              ? "Box has not been received into inventory yet"
              : `Box is ${box.status}`,
        });
        rejectedCount++;
        continue;
      }

      const now = new Date();
      const updated = await tx.inventoryBox.updateMany({
        where: {
          id: box.id,
          businessId: params.businessId,
          warehouseId: params.warehouseId,
          status: "AVAILABLE",
        },
        data: {
          status: "DISPATCHED",
          dispatchId: dispatch.id,
          dispatchedAt: now,
        },
      });

      if (updated.count === 0) {
        outcomes.push({
          boxId: box.id,
          boxNumber: box.boxNumber,
          status: "REJECTED",
          reason: "Concurrent update prevented duplicate dispatch",
        });
        rejectedCount++;
        continue;
      }

      await tx.stockMovement.create({
        data: {
          businessId: params.businessId,
          boxId: box.id,
          productId: box.productId,
          warehouseId: box.warehouseId,
          storageLocationId: box.storageLocationId,
          dispatchId: dispatch.id,
          performedById: params.userId,
          movementType: "STOCK_OUT",
          previousStatus: "AVAILABLE",
          newStatus: "DISPATCHED",
          quantity: box.quantity,
          referenceNumber: dispatch.referenceNumber,
          idempotencyKey: item.idempotencyKey,
          notes: params.notes || (params.destination ? `Destination: ${params.destination}` : null),
        },
      });

      outcomes.push({
        boxId: box.id,
        boxNumber: box.boxNumber,
        status: "SUCCEEDED",
        newStatus: "DISPATCHED",
      });
      succeededCount++;
    }

    if (succeededCount > 0) {
      await tx.stockDispatch.update({
        where: { id: dispatch.id },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
        },
      });
    }

    return {
      dispatchId: dispatch.id,
      referenceNumber: dispatch.referenceNumber,
      outcomes,
      succeededCount,
      rejectedCount,
    };
  });
}

export async function performBoxOperation(params: {
  businessId: string;
  userId: string;
  role: Role;
  boxId: string;
  action: "MARK_DAMAGED" | "RESTORE_AVAILABLE" | "ADJUST_QUANTITY" | "DEACTIVATE" | "TRANSFER_LOCATION";
  storageLocationId?: string | null;
  newQuantity?: number;
  notes?: string;
  idempotencyKey: string;
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.stockMovement.findFirst({
      where: { businessId: params.businessId, idempotencyKey: params.idempotencyKey },
    });
    if (existing) {
      return { idempotent: true, movement: existing };
    }

    const box = await tx.inventoryBox.findFirst({
      where: { id: params.boxId, businessId: params.businessId },
    });
    if (!box) {
      throw new Error("Box not found");
    }

    let movementType: MovementType;
    let nextStatus: BoxStatus = box.status;
    let nextQuantity = box.quantity;
    let nextLocationId = box.storageLocationId;

    if (params.action === "MARK_DAMAGED") {
      if (!hasPermission(params.role, "stock:damage")) {
        throw new Error("Only Owner or Manager can mark boxes as damaged");
      }
      if (box.status !== "AVAILABLE" && box.status !== "CREATED") {
        throw new Error(`Cannot mark ${box.status} box as damaged`);
      }
      movementType = "DAMAGE";
      nextStatus = "DAMAGED";
    } else if (params.action === "RESTORE_AVAILABLE") {
      if (!hasPermission(params.role, "stock:adjust")) {
        throw new Error("Only Owner or Manager can perform stock corrections/reversals");
      }
      if (box.status !== "DAMAGED" && box.status !== "DISPATCHED") {
        throw new Error(`Only DAMAGED or DISPATCHED boxes can be restored to AVAILABLE`);
      }
      movementType = "REVERSAL";
      nextStatus = "AVAILABLE";
    } else if (params.action === "ADJUST_QUANTITY") {
      if (!hasPermission(params.role, "stock:adjust")) {
        throw new Error("Only Owner or Manager can adjust box quantities");
      }
      if (!params.newQuantity || params.newQuantity <= 0) {
        throw new Error("Positive new quantity is required");
      }
      if (box.status === "DISPATCHED" || box.status === "INACTIVE") {
        throw new Error(`Cannot adjust quantity for ${box.status} box`);
      }
      movementType = "ADJUSTMENT";
      nextQuantity = params.newQuantity as unknown as typeof box.quantity;
    } else if (params.action === "DEACTIVATE") {
      if (!hasPermission(params.role, "stock:adjust")) {
        throw new Error("Only Owner or Manager can retire boxes");
      }
      if (box.status === "DISPATCHED") {
        throw new Error("Dispatched boxes cannot be deactivated");
      }
      movementType = "ADJUSTMENT";
      nextStatus = "INACTIVE";
    } else if (params.action === "TRANSFER_LOCATION") {
      if (!hasPermission(params.role, "stock:transfer")) {
        throw new Error("Insufficient permissions to transfer locations");
      }
      if (params.storageLocationId) {
        const loc = await tx.storageLocation.findFirst({
          where: {
            id: params.storageLocationId,
            businessId: params.businessId,
            warehouseId: box.warehouseId,
          },
        });
        if (!loc) {
          throw new Error("Target storage location must belong to the box's warehouse");
        }
      }
      movementType = "LOCATION_TRANSFER";
      nextLocationId = params.storageLocationId ?? null;
    } else {
      throw new Error("Unsupported action");
    }

    const updated = await tx.inventoryBox.updateMany({
      where: {
        id: box.id,
        businessId: params.businessId,
        status: box.status,
      },
      data: {
        status: nextStatus,
        quantity: nextQuantity,
        storageLocationId: nextLocationId,
      },
    });

    if (updated.count === 0) {
      throw new Error("Box state changed concurrently; please refresh and retry");
    }

    const movement = await tx.stockMovement.create({
      data: {
        businessId: params.businessId,
        boxId: box.id,
        productId: box.productId,
        warehouseId: box.warehouseId,
        storageLocationId: nextLocationId,
        performedById: params.userId,
        movementType,
        previousStatus: box.status,
        newStatus: nextStatus,
        quantity: nextQuantity,
        idempotencyKey: params.idempotencyKey,
        notes: params.notes || null,
      },
    });

    return { idempotent: false, movement };
  });
}
