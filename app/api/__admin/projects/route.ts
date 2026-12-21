import { NextResponse } from "next/server";
import {
  checkAdminRateLimit,
  isAuthenticatedAdmin,
  verifySameOrigin,
} from "../../../lib/admin-auth.server";
import { ProjectValidationError } from "../../../lib/project-schema";
import {
  readProjectsManifest,
  upsertScopedProject,
} from "../../../lib/projects-store.server";

export async function GET(request: Request) {
  const authenticated = await isAuthenticatedAdmin(request);
  if (!authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category") ?? undefined;
  const manifest = await readProjectsManifest({
    category,
    includeDrafts: true,
  });

  return NextResponse.json(
    { projects: manifest },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  const retryAfter = checkAdminRateLimit(request, "admin-projects-write", 30, 60_000);
  if (retryAfter !== null) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }
  const authenticated = await isAuthenticatedAdmin(request);
  if (!authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const result = await upsertScopedProject(body, { requireNew: true });
    return NextResponse.json(
      { success: "Project created.", ...result },
      { status: 201 },
    );
  } catch (error) {
    const status = error instanceof ProjectValidationError ? 400 : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create project" },
      { status },
    );
  }
}
