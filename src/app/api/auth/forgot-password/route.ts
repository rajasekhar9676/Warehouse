import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { forgotPasswordSchema } from "@/lib/validators";
import { generateOpaqueToken, hashToken } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Valid email required" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true, email: true },
    });

    let devResetUrl: string | undefined;

    if (user) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

      if (process.env.NODE_ENV !== "production") {
        devResetUrl = resetUrl;
      }
      // In production, integrate your transactional email provider (Resend/SES/Postmark) here.
      console.info(`[StockFlow Password Reset] ${user.email}: ${resetUrl}`);
    }

    return NextResponse.json({
      message:
        "If an account exists for that email, a password reset link has been generated.",
      devResetUrl,
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json({ error: "Unable to process request" }, { status: 500 });
  }
}
