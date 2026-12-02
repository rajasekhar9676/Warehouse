import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding StockFlow MySQL database...");

  const passwordHash = await bcrypt.hash("Demo@1234", 12);

  // Clean or upsert demo owner
  const owner = await prisma.user.upsert({
    where: { email: "owner@apexwarehousing.com" },
    update: {},
    create: {
      name: "Aarav Sharma",
      email: "owner@apexwarehousing.com",
      phone: "+91 98765 00001",
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: "manager@apexwarehousing.com" },
    update: {},
    create: {
      name: "Priya Nair",
      email: "manager@apexwarehousing.com",
      phone: "+91 98765 00002",
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const staff = await prisma.user.upsert({
    where: { email: "staff@apexwarehousing.com" },
    update: {},
    create: {
      name: "Rohan Verma",
      email: "staff@apexwarehousing.com",
      phone: "+91 98765 00003",
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const existingBusiness = await prisma.business.findUnique({
    where: { slug: "apex-warehousing" },
  });

  if (existingBusiness) {
    console.log("Demo workspace already exists. Skipping duplicate seed.");
    return;
  }

  const business = await prisma.business.create({
    data: {
      name: "Apex Warehousing & Logistics",
      slug: "apex-warehousing",
      ownerName: "Aarav Sharma",
      email: "ops@apexwarehousing.com",
      phone: "+91 20 2740 8899",
      address: "Plot 18, Chakan MIDC Phase II, Pune 410501",
      timezone: "Asia/Kolkata",
    },
  });

  await prisma.membership.createMany({
    data: [
      { businessId: business.id, userId: owner.id, role: "OWNER", status: "ACTIVE" },
      { businessId: business.id, userId: manager.id, role: "MANAGER", status: "ACTIVE" },
      { businessId: business.id, userId: staff.id, role: "STAFF", status: "ACTIVE" },
    ],
  });

  const whMain = await prisma.warehouse.create({
    data: {
      businessId: business.id,
      name: "Warehouse A (Main)",
      code: "WH-A",
      address: "Plot 18, Chakan MIDC Phase II, Pune",
      contactPerson: "Priya Nair",
      contactPhone: "+91 98765 00002",
      status: "ACTIVE",
    },
  });

  const whNorth = await prisma.warehouse.create({
    data: {
      businessId: business.id,
      name: "Warehouse B (Dispatch Hub)",
      code: "WH-B",
      address: "Gate 4, Bhiwandi Logistics Park, Thane",
      contactPerson: "Rohan Verma",
      contactPhone: "+91 98765 00003",
      status: "ACTIVE",
    },
  });

  const locA1 = await prisma.storageLocation.create({
    data: {
      businessId: business.id,
      warehouseId: whMain.id,
      zone: "Zone A",
      rack: "Rack 02",
      shelf: "Shelf 03",
      bin: "Bin 01",
      code: "ZA-R02-S03-B01",
    },
  });

  const locA2 = await prisma.storageLocation.create({
    data: {
      businessId: business.id,
      warehouseId: whMain.id,
      zone: "Zone B",
      rack: "Rack 01",
      shelf: "Shelf 01",
      bin: "Bin 04",
      code: "ZB-R01-S01-B04",
    },
  });

  const catPaper = await prisma.category.create({
    data: { businessId: business.id, name: "Paper" },
  });
  const catPack = await prisma.category.create({
    data: { businessId: business.id, name: "Packaging" },
  });
  const catHardware = await prisma.category.create({
    data: { businessId: business.id, name: "Hardware" },
  });

  const prodPaper = await prisma.product.create({
    data: {
      businessId: business.id,
      categoryId: catPaper.id,
      defaultWarehouseId: whMain.id,
      name: "A4 Copy Paper 80GSM",
      sku: "PAP-001",
      description: "500 sheets per ream, 10 reams per carton",
      unitOfMeasurement: "packs",
      lowStockThreshold: 3,
      isActive: true,
    },
  });

  const prodTape = await prisma.product.create({
    data: {
      businessId: business.id,
      categoryId: catPack.id,
      defaultWarehouseId: whMain.id,
      name: "BOPP Packing Tape 48mm",
      sku: "PKG-104",
      description: "Heavy duty clear acrylic adhesive tape",
      unitOfMeasurement: "rolls",
      lowStockThreshold: 4,
      isActive: true,
    },
  });

  const prodScanner = await prisma.product.create({
    data: {
      businessId: business.id,
      categoryId: catHardware.id,
      defaultWarehouseId: whNorth.id,
      name: "Handheld Barcode Scanner",
      sku: "HW-209",
      description: "2D wireless warehouse scanner unit",
      unitOfMeasurement: "pcs",
      lowStockThreshold: 2,
      isActive: true,
    },
  });

  const receipt = await prisma.stockReceipt.create({
    data: {
      businessId: business.id,
      warehouseId: whMain.id,
      createdById: manager.id,
      referenceNumber: "RCV-DEMO-001",
      supplierName: "Ballarpur Paper Mills",
      notes: "Initial stock batch",
      status: "COMPLETED",
      completedAt: new Date(Date.now() - 2 * 86400000),
    },
  });

  const pendingReceipt = await prisma.stockReceipt.create({
    data: {
      businessId: business.id,
      warehouseId: whMain.id,
      createdById: manager.id,
      referenceNumber: "RCV-DEMO-002",
      supplierName: "PackWell India",
      notes: "Awaiting unloading at Dock 2",
      status: "PENDING",
    },
  });

  const dispatch = await prisma.stockDispatch.create({
    data: {
      businessId: business.id,
      warehouseId: whMain.id,
      createdById: staff.id,
      referenceNumber: "DSP-DEMO-001",
      destination: "Mumbai Retail Distributor",
      status: "COMPLETED",
      completedAt: new Date(Date.now() - 86400000),
    },
  });

  const boxesSpec = [
    { num: 1, prod: prodPaper, wh: whMain, loc: locA1, qty: 10, status: "AVAILABLE" as const, daysAgo: 3 },
    { num: 2, prod: prodPaper, wh: whMain, loc: locA1, qty: 10, status: "AVAILABLE" as const, daysAgo: 3 },
    { num: 3, prod: prodPaper, wh: whMain, loc: locA1, qty: 10, status: "AVAILABLE" as const, daysAgo: 2 },
    { num: 4, prod: prodPaper, wh: whMain, loc: locA1, qty: 10, status: "DISPATCHED" as const, daysAgo: 1 },
    { num: 5, prod: prodTape, wh: whMain, loc: locA2, qty: 36, status: "AVAILABLE" as const, daysAgo: 2 },
    { num: 6, prod: prodTape, wh: whMain, loc: locA2, qty: 36, status: "DAMAGED" as const, daysAgo: 1 },
    { num: 7, prod: prodTape, wh: whMain, loc: locA2, qty: 36, status: "CREATED" as const, daysAgo: 0 },
    { num: 8, prod: prodTape, wh: whMain, loc: locA2, qty: 36, status: "CREATED" as const, daysAgo: 0 },
    { num: 9, prod: prodScanner, wh: whNorth, loc: null, qty: 5, status: "AVAILABLE" as const, daysAgo: 4 },
  ];

  for (const b of boxesSpec) {
    const boxNumber = `BOX-${String(b.num).padStart(5, "0")}`;
    const qrToken = `SF-${crypto.randomBytes(24).toString("base64url")}`;
    const createdAt = new Date(Date.now() - b.daysAgo * 86400000);

    const box = await prisma.inventoryBox.create({
      data: {
        businessId: business.id,
        productId: b.prod.id,
        warehouseId: b.wh.id,
        storageLocationId: b.loc?.id ?? null,
        receiptId: b.status !== "CREATED" ? receipt.id : pendingReceipt.id,
        dispatchId: b.status === "DISPATCHED" ? dispatch.id : null,
        boxNumber,
        qrToken,
        quantity: b.qty,
        unitOfMeasurement: b.prod.unitOfMeasurement,
        status: b.status,
        receivedAt: b.status !== "CREATED" ? createdAt : null,
        dispatchedAt: b.status === "DISPATCHED" ? new Date(Date.now() - 86400000) : null,
        createdAt,
      },
    });

    if (b.status !== "CREATED") {
      await prisma.stockMovement.create({
        data: {
          businessId: business.id,
          boxId: box.id,
          productId: b.prod.id,
          warehouseId: b.wh.id,
          storageLocationId: b.loc?.id ?? null,
          receiptId: receipt.id,
          performedById: manager.id,
          movementType: "STOCK_IN",
          previousStatus: "CREATED",
          newStatus: "AVAILABLE",
          quantity: b.qty,
          referenceNumber: receipt.referenceNumber,
          notes: "Seeded initial stock-in",
          createdAt,
        },
      });
    }

    if (b.status === "DISPATCHED") {
      await prisma.stockMovement.create({
        data: {
          businessId: business.id,
          boxId: box.id,
          productId: b.prod.id,
          warehouseId: b.wh.id,
          storageLocationId: b.loc?.id ?? null,
          dispatchId: dispatch.id,
          performedById: staff.id,
          movementType: "STOCK_OUT",
          previousStatus: "AVAILABLE",
          newStatus: "DISPATCHED",
          quantity: b.qty,
          referenceNumber: dispatch.referenceNumber,
          notes: "Dispatched to Mumbai Retail Distributor",
          createdAt: new Date(Date.now() - 86400000),
        },
      });
    }

    if (b.status === "DAMAGED") {
      await prisma.stockMovement.create({
        data: {
          businessId: business.id,
          boxId: box.id,
          productId: b.prod.id,
          warehouseId: b.wh.id,
          storageLocationId: b.loc?.id ?? null,
          performedById: manager.id,
          movementType: "DAMAGE",
          previousStatus: "AVAILABLE",
          newStatus: "DAMAGED",
          quantity: b.qty,
          notes: "Water damage observed during rack check",
          createdAt: new Date(Date.now() - 43200000),
        },
      });
    }
  }

  await prisma.boxSequence.create({
    data: {
      businessId: business.id,
      prefix: "BOX",
      nextNumber: boxesSpec.length + 1,
    },
  });

  console.log("Seed complete!");
  console.log("Demo Owner Login: owner@apexwarehousing.com / Demo@1234");
  console.log("Demo Manager Login: manager@apexwarehousing.com / Demo@1234");
  console.log("Demo Staff Login: staff@apexwarehousing.com / Demo@1234");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
