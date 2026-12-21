import type {
  LocalizedProjectRecord,
  Project,
  ProjectKind,
  ProjectMetric,
  ProjectStatus,
} from "../data/types";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_TEXT = 10_000;
const MAX_SHORT = 300;

export class ProjectValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectValidationError";
  }
}

export const isValidSlug = (value: string): boolean =>
  SLUG_REGEX.test(value) && value.length <= 100;

/**
 * Validates external/internal URLs to prevent javascript: / data: XSS vectors.
 */
export const sanitizeSafeUrl = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed.slice(0, 500);
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return undefined;
};

const cleanString = (
  value: unknown,
  field: string,
  maxLen: number,
  required = false,
): string => {
  if (typeof value !== "string") {
    if (required) throw new ProjectValidationError(`${field} is required.`);
    return "";
  }
  const trimmed = value.trim();
  if (required && !trimmed) {
    throw new ProjectValidationError(`${field} cannot be empty.`);
  }
  return trimmed.slice(0, maxLen);
};

const cleanStringArray = (value: unknown, maxItems = 30): string[] => {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, MAX_SHORT))
    .filter(Boolean)
    .slice(0, maxItems);
};

const cleanMetrics = (value: unknown): ProjectMetric[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const items = value
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === "object" && item !== null,
    )
    .map((item) => ({
      label: cleanString(item.label, "metric.label", 80),
      value: cleanString(item.value, "metric.value", 80),
    }))
    .filter((item) => item.label && item.value)
    .slice(0, 8);
  return items.length > 0 ? items : undefined;
};

const cleanKind = (value: unknown): ProjectKind => {
  if (value === "client" || value === "plugin" || value === "app") {
    return value;
  }
  return "app";
};

const cleanStatus = (value: unknown): ProjectStatus => {
  if (value === "draft" || value === "published") {
    return value;
  }
  return "published";
};

export function validateProjectPayload(
  input: unknown,
  fallbackId?: string,
): Project {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ProjectValidationError("Project payload must be an object.");
  }

  const raw = input as Record<string, unknown>;
  const id = cleanString(raw.id ?? fallbackId, "id", 100, true).toLowerCase();
  if (!isValidSlug(id)) {
    throw new ProjectValidationError(
      "Project slug/id must contain only lowercase letters, numbers, and hyphens.",
    );
  }

  const challenges = Array.isArray(raw.challenges)
    ? cleanStringArray(raw.challenges, 20)
    : cleanString(raw.challenges, "challenges", MAX_TEXT);

  const categoryIds = cleanStringArray(raw.categoryIds, 10).map((c) =>
    c.toLowerCase(),
  );

  return {
    id,
    title: cleanString(raw.title, "title", MAX_SHORT, true),
    description: cleanString(raw.description, "description", 1000, true),
    fullDescription: cleanString(
      raw.fullDescription ?? raw.description,
      "fullDescription",
      MAX_TEXT,
    ),
    challenges,
    techStack: cleanStringArray(raw.techStack, 25),
    categoryIds: categoryIds.length > 0 ? categoryIds : ["other"],
    featured: Boolean(raw.featured),
    featuredPro: Boolean(raw.featuredPro),
    liveUrl: sanitizeSafeUrl(raw.liveUrl),
    sourceUrl: sanitizeSafeUrl(raw.sourceUrl),
    image: sanitizeSafeUrl(raw.image),
    icon:
      typeof raw.icon === "string" ? raw.icon.trim().slice(0, 300) : undefined,
    video: sanitizeSafeUrl(raw.video),
    primaryRole: cleanString(raw.primaryRole, "primaryRole", 120) || undefined,
    coreTech: cleanString(raw.coreTech, "coreTech", 120) || undefined,
    category: cleanString(raw.category, "category", 120) || undefined,
    timeline: cleanString(raw.timeline, "timeline", 80) || undefined,
    kind: cleanKind(raw.kind),
    status: cleanStatus(raw.status),
    highlights: cleanStringArray(raw.highlights, 15),
    metrics: cleanMetrics(raw.metrics),
    updatedAt: new Date().toISOString(),
  };
}

export function validateLocalizedProjectRecord(
  input: unknown,
  fallbackId?: string,
): LocalizedProjectRecord {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ProjectValidationError("Record must be an object.");
  }

  const raw = input as Record<string, unknown>;
  const en = validateProjectPayload(raw.en ?? raw, fallbackId);

  let ar: Partial<Project> | undefined;
  if (raw.ar && typeof raw.ar === "object" && !Array.isArray(raw.ar)) {
    const arRaw = raw.ar as Record<string, unknown>;
    ar = {
      id: en.id,
      title: cleanString(arRaw.title, "ar.title", MAX_SHORT) || undefined,
      description:
        cleanString(arRaw.description, "ar.description", 1000) || undefined,
      fullDescription:
        cleanString(arRaw.fullDescription, "ar.fullDescription", MAX_TEXT) ||
        undefined,
      challenges: Array.isArray(arRaw.challenges)
        ? cleanStringArray(arRaw.challenges, 20)
        : cleanString(arRaw.challenges, "ar.challenges", MAX_TEXT) || undefined,
      primaryRole:
        cleanString(arRaw.primaryRole, "ar.primaryRole", 120) || undefined,
      category: cleanString(arRaw.category, "ar.category", 120) || undefined,
      timeline: cleanString(arRaw.timeline, "ar.timeline", 80) || undefined,
      highlights: cleanStringArray(arRaw.highlights, 15),
      metrics: cleanMetrics(arRaw.metrics),
    };
  }

  return { en, ar };
}
