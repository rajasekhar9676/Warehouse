import { describe, it, expect } from "vitest";
import { hasPermission } from "@/lib/rbac";

describe("RBAC permissions", () => {
  it("grants Owner full administrative and operational permissions", () => {
    expect(hasPermission("OWNER", "business:manage")).toBe(true);
    expect(hasPermission("OWNER", "employees:manage")).toBe(true);
    expect(hasPermission("OWNER", "products:delete")).toBe(true);
    expect(hasPermission("OWNER", "warehouses:manage")).toBe(true);
    expect(hasPermission("OWNER", "stock:adjust")).toBe(true);
    expect(hasPermission("OWNER", "reports:export")).toBe(true);
  });

  it("allows Warehouse Manager operations and reports without business/employee admin", () => {
    expect(hasPermission("MANAGER", "stock:in")).toBe(true);
    expect(hasPermission("MANAGER", "stock:out")).toBe(true);
    expect(hasPermission("MANAGER", "locations:manage")).toBe(true);
    expect(hasPermission("MANAGER", "reports:view")).toBe(true);
    expect(hasPermission("MANAGER", "reports:export")).toBe(true);
    expect(hasPermission("MANAGER", "business:manage")).toBe(false);
    expect(hasPermission("MANAGER", "employees:manage")).toBe(false);
    expect(hasPermission("MANAGER", "products:delete")).toBe(false);
  });

  it("restricts Warehouse Staff to scanning and stock operations", () => {
    expect(hasPermission("STAFF", "stock:in")).toBe(true);
    expect(hasPermission("STAFF", "stock:out")).toBe(true);
    expect(hasPermission("STAFF", "inventory:view")).toBe(true);
    expect(hasPermission("STAFF", "products:delete")).toBe(false);
    expect(hasPermission("STAFF", "business:manage")).toBe(false);
    expect(hasPermission("STAFF", "employees:manage")).toBe(false);
    expect(hasPermission("STAFF", "stock:adjust")).toBe(false);
    expect(hasPermission("STAFF", "reports:export")).toBe(false);
  });
});
