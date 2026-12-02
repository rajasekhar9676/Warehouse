import type { Role } from "@prisma/client";

export type Permission =
  | "business:manage"
  | "employees:manage"
  | "products:view"
  | "products:write"
  | "products:delete"
  | "warehouses:view"
  | "warehouses:manage"
  | "locations:manage"
  | "qr:generate"
  | "stock:in"
  | "stock:out"
  | "stock:transfer"
  | "stock:damage"
  | "stock:adjust"
  | "inventory:view"
  | "movements:view"
  | "reports:view"
  | "reports:export";

const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  OWNER: new Set<Permission>([
    "business:manage",
    "employees:manage",
    "products:view",
    "products:write",
    "products:delete",
    "warehouses:view",
    "warehouses:manage",
    "locations:manage",
    "qr:generate",
    "stock:in",
    "stock:out",
    "stock:transfer",
    "stock:damage",
    "stock:adjust",
    "inventory:view",
    "movements:view",
    "reports:view",
    "reports:export",
  ]),
  MANAGER: new Set<Permission>([
    "products:view",
    "products:write",
    "warehouses:view",
    "locations:manage",
    "qr:generate",
    "stock:in",
    "stock:out",
    "stock:transfer",
    "stock:damage",
    "stock:adjust",
    "inventory:view",
    "movements:view",
    "reports:view",
    "reports:export",
  ]),
  STAFF: new Set<Permission>([
    "products:view",
    "warehouses:view",
    "stock:in",
    "stock:out",
    "stock:transfer",
    "inventory:view",
    "movements:view",
  ]),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function getRoleLabel(role: Role): string {
  switch (role) {
    case "OWNER":
      return "Owner / Admin";
    case "MANAGER":
      return "Warehouse Manager";
    case "STAFF":
      return "Warehouse Staff";
  }
}

export function getPermissionsForRole(role: Role): Permission[] {
  return Array.from(ROLE_PERMISSIONS[role]);
}
