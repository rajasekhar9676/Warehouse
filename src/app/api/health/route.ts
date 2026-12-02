import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);
  const hasAuthSecret = Boolean(process.env.AUTH_SECRET);

  if (!hasDatabaseUrl) {
    return NextResponse.json(
      {
        ok: false,
        stage: "env",
        hasDatabaseUrl,
        hasAuthSecret,
        error: "DATABASE_URL environment variable is missing on the server.",
      },
      { status: 500 }
    );
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    const userCount = await prisma.user.count();

    return NextResponse.json({
      ok: true,
      hasDatabaseUrl,
      hasAuthSecret,
      userCount,
    });
  } catch (err) {
    const e = err as { code?: string; name?: string; message?: string };
    // Never leak DATABASE_URL credentials in error message
    const sanitizedMessage = (e.message || "Database error").replace(
      /mysql:\/\/[^@\s]+@/gi,
      "mysql://***:***@"
    );

    return NextResponse.json(
      {
        ok: false,
        stage: "database",
        hasDatabaseUrl,
        hasAuthSecret,
        errorName: e.name || "Error",
        errorCode: e.code || null,
        error: sanitizedMessage,
      },
      { status: 500 }
    );
  }
}
