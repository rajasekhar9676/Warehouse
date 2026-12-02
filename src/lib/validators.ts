import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, "Reset token is required"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const onboardingSchema = z.object({
  businessName: z.string().trim().min(2, "Business name is required").max(150),
  ownerName: z.string().trim().min(2, "Owner name is required").max(120),
  email: z.string().trim().email("Valid business email is required").toLowerCase(),
  phone: z.string().trim().min(5, "Phone number is required").max(40),
  address: z.string().trim().min(5, "Business address is required").max(500),
  timezone: z.string().trim().min(2).max(64).default("UTC"),
  initialWarehouseName: z.string().trim().max(150).optional(),
  initialWarehouseAddress: z.string().trim().max(500).optional(),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, "Product name is required").max(150),
  sku: z
    .string()
    .trim()
    .min(2, "SKU is required")
    .max(64)
    .transform((v) => v.toUpperCase()),
  categoryId: z.string().uuid().optional().nullable().or(z.literal("")),
  defaultWarehouseId: z.string().uuid().optional().nullable().or(z.literal("")),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  unitOfMeasurement: z.string().trim().min(1, "Unit is required").max(40),
  lowStockThreshold: z.coerce.number().int().min(0).max(100000),
  isActive: z.boolean().default(true),
});

export const warehouseSchema = z.object({
  name: z.string().trim().min(2, "Warehouse name is required").max(150),
  code: z
    .string()
    .trim()
    .min(2, "Code is required")
    .max(24)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9-]/g, "")),
  address: z.string().trim().min(4, "Address is required").max(500),
  contactPerson: z.string().trim().min(2, "Contact person is required").max(120),
  contactPhone: z.string().trim().max(40).optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

export const storageLocationSchema = z.object({
  warehouseId: z.string().uuid("Warehouse is required"),
  zone: z.string().trim().min(1, "Zone is required").max(40),
  rack: z.string().trim().min(1, "Rack is required").max(40),
  shelf: z.string().trim().min(1, "Shelf is required").max(40),
  bin: z.string().trim().max(40).optional().or(z.literal("")),
});

export const generateBoxesSchema = z.object({
  productId: z.string().uuid("Product is required"),
  warehouseId: z.string().uuid("Warehouse is required"),
  storageLocationId: z.string().uuid().optional().nullable().or(z.literal("")),
  quantityPerBox: z.coerce.number().positive("Quantity must be greater than 0").max(1000000),
  boxCount: z.coerce.number().int().min(1, "At least 1 box").max(200, "Max 200 boxes per batch"),
});

export const createReceiptSchema = z.object({
  warehouseId: z.string().uuid("Warehouse is required"),
  supplierName: z.string().trim().max(150).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const stockInCommitSchema = z.object({
  warehouseId: z.string().uuid("Warehouse is required"),
  receiptId: z.string().uuid().optional().nullable(),
  storageLocationId: z.string().uuid().optional().nullable(),
  completeReceipt: z.boolean().default(false),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        boxId: z.string().uuid(),
        idempotencyKey: z.string().min(8).max(120),
      })
    )
    .min(1, "At least one scanned box is required")
    .max(200),
});

export const createDispatchSchema = z.object({
  warehouseId: z.string().uuid("Warehouse is required"),
  destination: z.string().trim().max(150).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const stockOutCommitSchema = z.object({
  warehouseId: z.string().uuid("Warehouse is required"),
  dispatchId: z.string().uuid().optional().nullable(),
  destination: z.string().trim().max(150).optional(),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        boxId: z.string().uuid(),
        idempotencyKey: z.string().min(8).max(120),
      })
    )
    .min(1, "At least one scanned box is required")
    .max(200),
});

export const boxActionSchema = z.object({
  action: z.enum(["MARK_DAMAGED", "RESTORE_AVAILABLE", "ADJUST_QUANTITY", "DEACTIVATE", "TRANSFER_LOCATION"]),
  storageLocationId: z.string().uuid().optional().nullable(),
  newQuantity: z.coerce.number().positive().max(1000000).optional(),
  notes: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().min(8).max(120),
});

export const inviteEmployeeSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  role: z.enum(["OWNER", "MANAGER", "STAFF"]),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(10),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  password: z.string().min(8).max(128),
});
