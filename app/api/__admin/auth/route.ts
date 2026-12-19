import { NextResponse } from "next/server";
import {
  verifyAdminCredentials,
  setAdminSessionCookie,
  clearAdminSessionCookie,
  isAuthenticatedAdmin,
  getAdminRoutePath,
} from "../../../lib/admin-auth.server";

// In-memory rate limiter for login brute-force protection per serverless instance
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

const getClientIp = (request: Request): string => {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") ?? "unknown";
};

const isRateLimited = (ip: string): number | null => {
  const entry = failedAttempts.get(ip);
  if (!entry) return null;
  if (Date.now() > entry.resetAt) {
    failedAttempts.delete(ip);
    return null;
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return Math.ceil((entry.resetAt - Date.now()) / 1000);
  }
  return null;
};

const recordFailedAttempt = (ip: string) => {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    failedAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
};

export async function GET(request: Request) {
  const authenticated = await isAuthenticatedAdmin(request);
  return NextResponse.json(
    authenticated
      ? { authenticated: true, adminRoutePath: getAdminRoutePath() }
      : { authenticated: false },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData().catch(async () => {
      const body = await request.json().catch(() => ({}));
      const fd = new FormData();
      Object.entries(body).forEach(([k, v]) => fd.append(k, String(v)));
      return fd;
    });

    const intent = String(formData.get("intent") ?? "");

    if (intent === "logout") {
      await clearAdminSessionCookie();
      return NextResponse.json({ success: "Logged out successfully" });
    }

    if (intent === "login") {
      const ip = getClientIp(request);
      const retryAfter = isRateLimited(ip);
      if (retryAfter !== null) {
        return NextResponse.json(
          { error: "Too many login attempts. Please try again later." },
          { status: 429, headers: { "Retry-After": String(retryAfter) } },
        );
      }

      const username = String(formData.get("username") ?? "");
      const password = String(formData.get("password") ?? "");

      const isValid = await verifyAdminCredentials(username, password);
      if (!isValid) {
        recordFailedAttempt(ip);
        return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
      }

      failedAttempts.delete(ip);
      await setAdminSessionCookie();
      return NextResponse.json({ success: "Logged in successfully" });
    }

    return NextResponse.json({ error: "Unknown auth intent" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Authentication failed" },
      { status: 500 },
    );
  }
}
