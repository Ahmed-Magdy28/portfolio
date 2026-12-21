import { NextResponse } from "next/server";
import {
  checkAdminRateLimit,
  isAuthenticatedAdmin,
  verifySameOrigin,
} from "../../../../../lib/admin-auth.server";
import { ProjectValidationError } from "../../../../../lib/project-schema";
import {
  deleteScopedProject,
  readScopedProjectRecord,
  upsertScopedProject,
} from "../../../../../lib/projects-store.server";

interface RouteParams {
  params: Promise<{ category: string; slug: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  const authenticated = await isAuthenticatedAdmin(request);
  if (!authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { category, slug } = await params;
  const record = await readScopedProjectRecord(category, slug);
  if (!record) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  return NextResponse.json(
    { record },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request, { params }: RouteParams) {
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

  const { category, slug } = await params;
  try {
    const body = await request.json();
    const result = await upsertScopedProject(body, {
      previousCategory: category,
      previousSlug: slug,
    });
    return NextResponse.json({ success: "Project updated.", ...result });
  } catch (error) {
    const status = error instanceof ProjectValidationError ? 400 : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update project" },
      { status },
    );
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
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

  const { category, slug } = await params;
  try {
    const deleted = await deleteScopedProject(category, slug);
    if (!deleted) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    return NextResponse.json({ success: "Project deleted." });
  } catch (error) {
    const status = error instanceof ProjectValidationError ? 400 : 500;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to delete project" },
      { status },
    );
  }
}
