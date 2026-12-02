import Link from "next/link";
import { redirect } from "next/navigation";
import { QrCode, ArrowRight, ShieldCheck, ScanLine, History, Boxes } from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export default async function HomePage() {
  const session = await getCurrentSession();
  if (session?.activeBusinessId) {
    redirect("/dashboard");
  }
  if (session && !session.activeBusinessId) {
    redirect("/onboarding");
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <QrCode className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight">StockFlow</span>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href="/register">Create workspace</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            Box-Level QR Warehouse Tracking
          </div>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Scan boxes in. Scan boxes out. Know every physical unit in your warehouse.
          </h1>
          <p className="mt-5 text-lg text-slate-600">
            StockFlow gives warehouses and godowns unique opaque QR labels for every physical box,
            instant mobile camera scanning, atomic inventory updates, and complete movement traceability.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/register">
                Start Free Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/login">Sign In to Warehouse</Link>
            </Button>
          </div>
        </div>

        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <QrCode className="h-6 w-6 text-slate-900" />
            <h2 className="mt-3 font-semibold text-slate-900">Unique Box QR Labels</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Generate opaque, tamper-proof QR tokens per physical box and print A4 label sheets or PDFs.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <ScanLine className="h-6 w-6 text-emerald-600" />
            <h2 className="mt-3 font-semibold text-slate-900">Mobile Camera Scanning</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Rear-camera continuous scanning with duplicate-scan protection and manual code fallback.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <Boxes className="h-6 w-6 text-slate-900" />
            <h2 className="mt-3 font-semibold text-slate-900">Atomic Stock Transitions</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Transactional MySQL updates ensure no box can ever be received or dispatched twice.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <History className="h-6 w-6 text-slate-900" />
            <h2 className="mt-3 font-semibold text-slate-900">Full Movement Ledger</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Every stock-in, dispatch, damage report, and bin transfer is permanently audited with user and timestamp.
            </p>
          </div>
        </div>

        <div className="mt-12 flex items-center gap-2 text-sm text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          Strict multi-tenant isolation & role-based access control for Owners, Managers, and Warehouse Staff.
        </div>
      </main>
    </div>
  );
}
