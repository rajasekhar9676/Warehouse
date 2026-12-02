"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import {
  LayoutDashboard,
  Package,
  QrCode,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Warehouse,
  History,
  BarChart3,
  Users,
  Settings,
  ScanLine,
  Menu,
  X,
  LogOut,
  Building2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getRoleLabel, hasPermission, type Permission } from "@/lib/rbac";
import { Button } from "@/components/ui/button";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: Permission;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Products", href: "/products", icon: Package, permission: "products:view" },
  { label: "QR Labels", href: "/qr-labels", icon: QrCode, permission: "qr:generate" },
  { label: "Stock In", href: "/stock-in", icon: ArrowDownToLine, permission: "stock:in" },
  { label: "Stock Out", href: "/stock-out", icon: ArrowUpFromLine, permission: "stock:out" },
  { label: "Inventory", href: "/inventory", icon: Boxes, permission: "inventory:view" },
  { label: "Warehouses", href: "/warehouses", icon: Warehouse, permission: "warehouses:view" },
  { label: "Movements", href: "/movements", icon: History, permission: "movements:view" },
  { label: "Reports", href: "/reports", icon: BarChart3, permission: "reports:view" },
  { label: "Employees", href: "/employees", icon: Users, permission: "employees:manage" },
  { label: "Settings", href: "/settings", icon: Settings },
];

interface AppShellProps {
  children: React.ReactNode;
  user: { id: string; name: string; email: string };
  business: { id: string; name: string; timezone: string };
  role: Role;
  businesses: Array<{ id: string; name: string; role: Role }>;
}

export function AppShell({ children, user, business, role, businesses }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.permission || hasPermission(role, item.permission)
  );

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handleSwitchBusiness(businessId: string) {
    if (businessId === business.id) return;
    await fetch("/api/auth/switch-business", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessId }),
    });
    router.refresh();
  }

  const SidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-slate-950">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-white">StockFlow</p>
            <p className="text-[11px] text-slate-400">QR Warehouse SaaS</p>
          </div>
        </Link>
        <button
          type="button"
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
          <Building2 className="h-3.5 w-3.5" />
          <span>Workspace</span>
        </div>
        {businesses.length > 1 ? (
          <select
            value={business.id}
            onChange={(e) => handleSwitchBusiness(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-white focus:outline-none"
          >
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        ) : (
          <p className="mt-1 truncate text-sm font-semibold text-white">{business.name}</p>
        )}
        <p className="mt-0.5 text-[11px] text-emerald-400">{getRoleLabel(role)}</p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-slate-800 text-white"
                  : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", active ? "text-emerald-400" : "text-slate-400")} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-3 space-y-2">
        <Link
          href="/scan"
          onClick={() => setMobileOpen(false)}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          <ScanLine className="h-4 w-4" />
          Quick QR Scanner
        </Link>
        <div className="flex items-center justify-between rounded-lg bg-slate-800/70 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-white">{user.name}</p>
            <p className="truncate text-[11px] text-slate-400">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-700 hover:text-white"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw]">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-slate-900">{business.name}</p>
              <p className="text-xs text-slate-500">Timezone: {business.timezone}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex">
              <Link href="/stock-in">
                <ArrowDownToLine className="h-4 w-4 text-emerald-600" />
                Receive
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex">
              <Link href="/stock-out">
                <ArrowUpFromLine className="h-4 w-4 text-red-600" />
                Dispatch
              </Link>
            </Button>
            <Button size="sm" variant="success" asChild>
              <Link href="/scan">
                <ScanLine className="h-4 w-4" />
                <span>Scan QR</span>
              </Link>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 sm:p-6 lg:pb-8">{children}</main>

        {/* Mobile Bottom Quick Bar */}
        <nav className="no-print fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white py-2 lg:hidden">
          <Link href="/dashboard" className="flex flex-col items-center gap-0.5 text-[11px] font-medium text-slate-700">
            <LayoutDashboard className="h-5 w-5" />
            Home
          </Link>
          <Link href="/stock-in" className="flex flex-col items-center gap-0.5 text-[11px] font-medium text-emerald-700">
            <ArrowDownToLine className="h-5 w-5" />
            Stock In
          </Link>
          <Link
            href="/scan"
            className="flex h-11 w-14 items-center justify-center rounded-xl bg-slate-900 text-white shadow"
          >
            <ScanLine className="h-5 w-5" />
          </Link>
          <Link href="/stock-out" className="flex flex-col items-center gap-0.5 text-[11px] font-medium text-red-700">
            <ArrowUpFromLine className="h-5 w-5" />
            Stock Out
          </Link>
          <Link href="/inventory" className="flex flex-col items-center gap-0.5 text-[11px] font-medium text-slate-700">
            <Boxes className="h-5 w-5" />
            Boxes
          </Link>
        </nav>
      </div>
    </div>
  );
}
