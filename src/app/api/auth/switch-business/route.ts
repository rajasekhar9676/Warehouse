import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";

const switchSchema = z.object({
  businessId: z.string().uuid(),
});

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = switchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid business ID" }, { status: 400 });
  }

  const membership = session.memberships.find(
    (m) => m.businessId === parsed.data.businessId && m.status === "ACTIVE"
  );

  if (!membership) {
    return NextResponse.json({ error: "Access denied to workspace" }, { status: 403 });
  }

  await prisma.session.update({
    where: { id: session.sessionId },
    data: { activeBusinessId: membership.businessId },
  });

  return NextResponse.json({ ok: true });
}
