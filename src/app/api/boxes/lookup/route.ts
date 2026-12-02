import { NextResponse } from "next/server";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { lookupBoxByCode } from "@/lib/inventory-service";

export async function GET(req: Request) {
  try {
    const ctx = await requireApiTenantContext("inventory:view");
    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code") || "";

    if (!code.trim()) {
      return NextResponse.json({ error: "QR token or box code is required" }, { status: 400 });
    }

    const result = await lookupBoxByCode(ctx.businessId, code);
    if (!result.found || !result.box) {
      return NextResponse.json(
        { found: false, error: "Invalid QR code or box not found in your workspace" },
        { status: 404 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Box lookup failed" }, { status: 500 });
  }
}
