import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

const adminUsername = process.env.ADMIN_USERNAME ?? 'admin';
const adminPassword = process.env.ADMIN_PASSWORD ?? 'change-me';
const sessionSecret =
  process.env.ADMIN_SESSION_SECRET ||
  createHmac('sha256', 'portfolio-fallback-key').update(adminPassword).digest('hex');

const ADMIN_COOKIE_NAME = '__portfolio_admin';
const ADMIN_HINT_COOKIE_NAME = '__portfolio_admin_hint';

const safeCompare = (left: string, right: string) => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
};

// Sign the session payload with HMAC-SHA256 so cookies cannot be forged
const signSessionToken = (username: string): string => {
  const sig = createHmac('sha256', sessionSecret).update(username).digest('hex');
  return `${username}.${sig}`;
};

const verifySessionToken = (token: string | undefined): boolean => {
  if (!token) return false;
  const dotIndex = token.lastIndexOf('.');
  if (dotIndex <= 0) return false;

  const username = token.slice(0, dotIndex);
  if (!safeCompare(username, adminUsername)) return false;

  const expectedToken = signSessionToken(adminUsername);
  return safeCompare(token, expectedToken);
};

export const getAdminRoutePath = () => {
  const path = process.env.ADMIN_ROUTE_PATH ?? 'vault-7f3a-admin';
  return path.startsWith('/') ? path.slice(1) : path;
};

export async function isAuthenticatedAdmin(request?: Request): Promise<boolean> {
  let cookieVal: string | undefined;

  if (request) {
    const raw = request.headers.get('cookie') ?? '';
    const match = raw.match(/__portfolio_admin=([^;]+)/);
    cookieVal = match ? decodeURIComponent(match[1]) : undefined;
  } else {
    try {
      const cookieStore = await cookies();
      cookieVal = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    } catch {
      // Outside request context
    }
  }

  return verifySessionToken(cookieVal);
}

export async function requireAdmin(request?: Request) {
  const authenticated = await isAuthenticatedAdmin(request);
  if (!authenticated) {
    throw new Error('Unauthorized');
  }
}

export async function setAdminSessionCookie() {
  const cookieStore = await cookies();
  const maxAge = 60 * 60 * 24 * 7;
  const isProd = process.env.NODE_ENV === 'production';

  cookieStore.set(ADMIN_COOKIE_NAME, signSessionToken(adminUsername), {
    httpOnly: true,
    maxAge,
    path: '/',
    sameSite: 'lax',
    secure: isProd,
  });

  // Non-sensitive hint cookie lets client components check auth only for logged-in admins
  cookieStore.set(ADMIN_HINT_COOKIE_NAME, '1', {
    httpOnly: false,
    maxAge,
    path: '/',
    sameSite: 'lax',
    secure: isProd,
  });
}

export async function clearAdminSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE_NAME);
  cookieStore.delete(ADMIN_HINT_COOKIE_NAME);
}

export async function verifyAdminCredentials(username: string, password: string): Promise<boolean> {
  if (!safeCompare(username, adminUsername) || !safeCompare(password, adminPassword)) {
    return false;
  }
  return true;
}

/**
 * Verifies same-origin for state-changing requests (CSRF defense-in-depth).
 */
export function verifySameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) {
    // Allow non-browser or same-origin requests without an Origin header only when Fetch-Site is not cross-site
    const fetchSite = request.headers.get('sec-fetch-site');
    return fetchSite !== 'cross-site';
  }
  try {
    const originUrl = new URL(origin);
    return originUrl.host === host;
  } catch {
    return false;
  }
}

const writeBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Simple in-memory per-IP rate limiter for admin write/upload endpoints.
 */
export function checkAdminRateLimit(
  request: Request,
  bucket: string,
  maxRequests = 60,
  windowMs = 60_000,
): number | null {
  const forwarded = request.headers.get('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0]?.trim() || 'unknown' : 'unknown';
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const entry = writeBuckets.get(key);

  if (!entry || now > entry.resetAt) {
    writeBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }

  if (entry.count >= maxRequests) {
    return Math.ceil((entry.resetAt - now) / 1000);
  }

  entry.count += 1;
  return null;
}
