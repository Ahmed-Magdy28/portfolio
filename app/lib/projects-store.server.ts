import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  LocalizedProjectRecord,
  Project,
  ProjectManifestEntry,
} from "../data/types";
import type { ContentLocale } from "./content.server";
import {
  isValidSlug,
  ProjectValidationError,
  validateLocalizedProjectRecord,
} from "./project-schema";

const PROJECTS_DIR = path.join(process.cwd(), "app", "content", "projects");
const MANIFEST_FILE = path.join(PROJECTS_DIR, "manifest.json");

/**
 * Resolves a project file path safely inside PROJECTS_DIR, blocking path traversal.
 */
function resolveProjectFile(category: string, slug: string): string {
  const cleanCat = category.trim().toLowerCase();
  const cleanSlug = slug.trim().toLowerCase();

  if (!isValidSlug(cleanCat) || !isValidSlug(cleanSlug)) {
    throw new ProjectValidationError("Invalid category or project slug.");
  }

  const target = path.resolve(PROJECTS_DIR, cleanCat, `${cleanSlug}.json`);
  const base = path.resolve(PROJECTS_DIR);
  if (!target.startsWith(`${base}${path.sep}`)) {
    throw new ProjectValidationError("Resolved path escapes projects directory.");
  }

  return target;
}

export function getPrimaryCategory(categoryIds?: string[]): string {
  if (!Array.isArray(categoryIds) || categoryIds.length === 0) {
    return "other";
  }
  const first = categoryIds.find((c) => isValidSlug(c));
  return first || "other";
}

function toManifestEntry(record: LocalizedProjectRecord): ProjectManifestEntry {
  const { en, ar } = record;
  const categoryIds =
    en.categoryIds && en.categoryIds.length > 0 ? en.categoryIds : ["other"];
  const primaryCategory = getPrimaryCategory(categoryIds);

  return {
    slug: en.id,
    primaryCategory,
    categoryIds,
    kind: en.kind ?? (primaryCategory === "wordpress" ? "client" : "app"),
    status: en.status ?? "published",
    featured: Boolean(en.featured),
    featuredPro: Boolean(en.featuredPro),
    titleEn: en.title,
    titleAr: ar?.title || en.title,
    summaryEn: en.description,
    summaryAr: ar?.description || en.description,
    techStack: en.techStack ?? [],
    image: en.image,
    icon: en.icon,
    liveUrl: en.liveUrl,
    sourceUrl: en.sourceUrl,
    updatedAt: en.updatedAt ?? new Date().toISOString(),
  };
}

/**
 * Converts a minimal manifest entry to a lightweight Project card shape
 * without loading full project JSON payloads.
 */
export function manifestEntryToCardProject(
  entry: ProjectManifestEntry,
  locale: ContentLocale,
): Project {
  return {
    id: entry.slug,
    title: locale === "ar" ? entry.titleAr : entry.titleEn,
    description: locale === "ar" ? entry.summaryAr : entry.summaryEn,
    featured: entry.featured,
    featuredPro: entry.featuredPro,
    categoryIds: entry.categoryIds,
    techStack: entry.techStack,
    image: entry.image,
    icon: entry.icon,
    liveUrl: entry.liveUrl,
    sourceUrl: entry.sourceUrl,
    fullDescription: "",
    challenges: "",
    kind: entry.kind,
    status: entry.status,
    updatedAt: entry.updatedAt,
  };
}

export async function readProjectsManifest(options?: {
  category?: string;
  includeDrafts?: boolean;
}): Promise<ProjectManifestEntry[]> {
  try {
    const raw = await readFile(MANIFEST_FILE, "utf-8");
    const parsed = JSON.parse(raw) as ProjectManifestEntry[];
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((item) => {
      if (!options?.includeDrafts && item.status === "draft") {
        return false;
      }
      if (options?.category) {
        const cat = options.category.toLowerCase();
        return (
          item.primaryCategory === cat || item.categoryIds.includes(cat)
        );
      }
      return true;
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function writeProjectsManifest(entries: ProjectManifestEntry[]) {
  await mkdir(PROJECTS_DIR, { recursive: true });
  await writeFile(
    MANIFEST_FILE,
    `${JSON.stringify(entries, null, 2)}\n`,
    "utf-8",
  );
}

export async function readScopedProjectRecord(
  category: string,
  slug: string,
): Promise<LocalizedProjectRecord | null> {
  try {
    const filePath = resolveProjectFile(category, slug);
    const raw = await readFile(filePath, "utf-8");
    return JSON.parse(raw) as LocalizedProjectRecord;
  } catch (error) {
    if (
      error instanceof ProjectValidationError ||
      (error as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return null;
    }
    throw error;
  }
}

export function resolveLocalizedProject(
  record: LocalizedProjectRecord,
  locale: ContentLocale,
): Project {
  if (locale === "en" || !record.ar) {
    return record.en;
  }
  return {
    ...record.en,
    ...Object.fromEntries(
      Object.entries(record.ar).filter(([, v]) => v !== undefined && v !== ""),
    ),
  };
}

export async function upsertScopedProject(
  input: unknown,
  options?: {
    previousCategory?: string;
    previousSlug?: string;
    requireNew?: boolean;
  },
): Promise<{
  record: LocalizedProjectRecord;
  manifestEntry: ProjectManifestEntry;
}> {
  const validated = validateLocalizedProjectRecord(input, options?.previousSlug);
  const entry = toManifestEntry(validated);
  const manifest = await readProjectsManifest({ includeDrafts: true });

  const slugCollision = manifest.find((item) => {
    if (options?.requireNew) {
      return item.slug === entry.slug;
    }
    return (
      item.slug === entry.slug &&
      options?.previousSlug &&
      item.slug !== options.previousSlug
    );
  });

  if (slugCollision) {
    throw new ProjectValidationError(
      `A project with slug "${entry.slug}" already exists.`,
    );
  }

  const targetFile = resolveProjectFile(entry.primaryCategory, entry.slug);
  await mkdir(path.dirname(targetFile), { recursive: true });
  await writeFile(
    targetFile,
    `${JSON.stringify(validated, null, 2)}\n`,
    "utf-8",
  );

  // Remove old slice file if category or slug changed during an update
  if (
    options?.previousCategory &&
    options?.previousSlug &&
    (options.previousCategory !== entry.primaryCategory ||
      options.previousSlug !== entry.slug)
  ) {
    try {
      const oldFile = resolveProjectFile(
        options.previousCategory,
        options.previousSlug,
      );
      await rm(oldFile, { force: true });
    } catch {
      // Ignore cleanup errors for old path
    }
  }

  const matchSlug = options?.previousSlug ?? entry.slug;
  const existingIndex = manifest.findIndex((item) => item.slug === matchSlug);
  const nextManifest = [...manifest];
  if (existingIndex >= 0) {
    nextManifest[existingIndex] = entry;
  } else {
    nextManifest.unshift(entry);
  }

  await writeProjectsManifest(nextManifest);
  return { record: validated, manifestEntry: entry };
}

export async function deleteScopedProject(
  category: string,
  slug: string,
): Promise<boolean> {
  const filePath = resolveProjectFile(category, slug);
  const manifest = await readProjectsManifest({ includeDrafts: true });
  const nextManifest = manifest.filter((item) => item.slug !== slug);

  if (nextManifest.length === manifest.length) {
    return false;
  }

  await rm(filePath, { force: true });
  await writeProjectsManifest(nextManifest);
  return true;
}
