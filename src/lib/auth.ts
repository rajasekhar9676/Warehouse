import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import type { Business, Membership, Role, User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hasPermission, type Permission } from "@/lib/rbac";

const SESSION_COOKIE_NAME = "stockflow_session";
const SESSION_TTL_DAYS = 14;

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET || "dev-stockflow-session-secret-change-in-production-32bytes";
  return new TextEncoder().encode(secret);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateOpaqueToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string, activeBusinessId?: string | null): Promise<string> {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      userId,
      activeBusinessId: activeBusinessId ?? null,
      tokenHash,
      expiresAt,
    },
  });

  const jwt = await new SignJWT({ sid: session.id, tok: rawToken })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_DAYS}d`)
    .sign(getSecretKey());

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, jwt, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });

  return session.id;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, getSecretKey());
      const sid = typeof payload.sid === "string" ? payload.sid : null;
      if (sid) {
        await prisma.session.deleteMany({ where: { id: sid } });
      }
    } catch {
      // Ignore invalid cookie on logout
    }
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export interface AuthSessionContext {
  sessionId: string;
  user: Pick<User, "id" | "name" | "email" | "phone">;
  activeBusinessId: string | null;
  business: Business | null;
  membership: Membership | null;
  role: Role | null;
  memberships: Array<Membership & { business: Business }>;
}

export async function getCurrentSession(): Promise<AuthSessionContext | null> {
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!cookieValue) return null;

  try {
    const { payload } = await jwtVerify(cookieValue, getSecretKey());
    const sid = typeof payload.sid === "string" ? payload.sid : null;
    const rawTok = typeof payload.tok === "string" ? payload.tok : null;
    if (!sid || !rawTok) return null;

    const session = await prisma.session.findUnique({
      where: { id: sid },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date()) {
      return null;
    }

    if (session.tokenHash !== hashToken(rawTok)) {
      return null;
    }

    const memberships = await prisma.membership.findMany({
      where: {
        userId: session.userId,
        status: "ACTIVE",
      },
      include: {
        business: true,
      },
      orderBy: { createdAt: "asc" },
    });

    const activeMembership =
      memberships.find((m) => m.businessId === session.activeBusinessId) ??
      memberships[0] ??
      null;

    if (activeMembership && session.activeBusinessId !== activeMembership.businessId) {
      await prisma.session.update({
        where: { id: session.id },
        data: { activeBusinessId: activeMembership.businessId },
      });
    }

    return {
      sessionId: session.id,
      user: session.user,
      activeBusinessId: activeMembership?.businessId ?? null,
      business: activeMembership?.business ?? null,
      membership: activeMembership,
      role: activeMembership?.role ?? null,
      memberships,
    };
  } catch {
    return null;
  }
}

export interface TenantContext {
  sessionId: string;
  user: Pick<User, "id" | "name" | "email" | "phone">;
  businessId: string;
  business: Business;
  membership: Membership;
  role: Role;
  memberships: Array<Membership & { business: Business }>;
}

export async function requireAuthenticatedUser(): Promise<AuthSessionContext> {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireTenantContext(permission?: Permission): Promise<TenantContext> {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (!session.business || !session.membership || !session.role || !session.activeBusinessId) {
    redirect("/onboarding");
  }
  if (permission && !hasPermission(session.role, permission)) {
    redirect("/dashboard?error=forbidden");
  }
  return {
    sessionId: session.sessionId,
    user: session.user,
    businessId: session.activeBusinessId,
    business: session.business,
    membership: session.membership,
    role: session.role,
    memberships: session.memberships,
  };
}

export class ApiAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function requireApiTenantContext(permission?: Permission): Promise<TenantContext> {
  const session = await getCurrentSession();
  if (!session) {
    throw new ApiAuthError("Authentication required", 401);
  }
  if (!session.business || !session.membership || !session.role || !session.activeBusinessId) {
    throw new ApiAuthError("Business onboarding incomplete", 403);
  }
  if (permission && !hasPermission(session.role, permission)) {
    throw new ApiAuthError("Insufficient permissions for this action", 403);
  }
  return {
    sessionId: session.sessionId,
    user: session.user,
    businessId: session.activeBusinessId,
    business: session.business,
    membership: session.membership,
    role: session.role,
    memberships: session.memberships,
  };
}
