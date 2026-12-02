import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiAuthError, requireApiTenantContext } from "@/lib/auth";
import { isValidTimezone } from "@/lib/utils";

const businessSettingsSchema = z.object({
  name: z.string().trim().min(2).max(150),
  ownerName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().min(5).max(40),
  address: z.string().trim().min(5).max(500),
  timezone: z.string().trim().min(2).max(64),
});

export async function PATCH(req: Request) {
  try {
    const ctx = await requireApiTenantContext("business:manage");
    const body = await req.json();
    const parsed = businessSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid business settings" },
        { status: 400 }
      );
    }

    if (!isValidTimezone(parsed.data.timezone)) {
      return NextResponse.json({ error: "Invalid IANA timezone" }, { status: 400 });
    }

    const updated = await prisma.business.update({
      where: { id: ctx.businessId },
      data: parsed.data,
    });

    return NextResponse.json({ business: updated });
  } catch (err) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update business settings" }, { status: 500 });
  }
}
