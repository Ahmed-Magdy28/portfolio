export interface TextBlock {
  id: string;
  type: "text";
  text: string;
}

export interface VideoBlock {
  id: string;
  type: "video";
  url: string;
}

export interface CodeBlockItem {
  id: string;
  type: "code";
  code: string;
  language?: string;
}

export interface LinkBlock {
  id: string;
  type: "link";
  label: string;
  url: string;
}

export interface ImageBlock {
  id: string;
  type: "image";
  url: string;
  alt?: string;
  width?: string;
  height?: string;
  aspectRatio?: "auto" | "square" | "video" | "wide";
}

export interface HashtagsBlock {
  id: string;
  type: "hashtags";
  tags: string[];
}

export interface RoadmapStep {
  id: string;
  title: string;
  description: string;
  status: "completed" | "in-progress" | "planned";
  priority?: "low" | "medium" | "high";
}

export interface Version {
  id: string;
  version: string;
  releaseDate: string;
  title?: string;
  changes: string[];
  type: "major" | "minor" | "patch";
}

export type ContentBlock =
  | TextBlock
  | VideoBlock
  | CodeBlockItem
  | LinkBlock
  | ImageBlock
  | HashtagsBlock;

export interface AccordionItem {
  id: string;
  title: string;
  content: string;
  code?: string;
  language?: string;
  video?: string;
  linkLabel?: string;
  linkUrl?: string;
  blocks?: ContentBlock[];
  difficulty?: "easy" | "medium" | "hard";
}

export interface ProjectCategory {
  id: string;
  nameEn: string;
  nameAr: string;
  isHidden?: boolean;
}

export interface ExperienceItem {
  id: string;
  role: string;
  company: string;
  location?: string;
  period: string;
  note?: string;
  highlights: string[];
}

export interface EducationItem {
  id: string;
  degree: string;
  institution: string;
  period: string;
  highlights: string[];
}

export type ProjectKind = "client" | "plugin" | "app";
export type ProjectStatus = "published" | "draft";

export interface ProjectMetric {
  label: string;
  value: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  featured?: boolean;
  featuredPro?: boolean;
  categoryIds?: string[];
  techStack: string[];
  liveUrl?: string;
  sourceUrl?: string;
  image?: string;
  icon?: string;
  fullDescription: string;
  challenges: string | string[];
  video?: string;
  primaryRole?: string;
  coreTech?: string;
  category?: string;
  timeline?: string;
  kind?: ProjectKind;
  status?: ProjectStatus;
  highlights?: string[];
  metrics?: ProjectMetric[];
  updatedAt?: string;
}

export interface ProjectManifestEntry {
  slug: string;
  primaryCategory: string;
  categoryIds: string[];
  kind: ProjectKind;
  status: ProjectStatus;
  featured: boolean;
  featuredPro: boolean;
  titleEn: string;
  titleAr: string;
  summaryEn: string;
  summaryAr: string;
  techStack: string[];
  image?: string;
  icon?: string;
  liveUrl?: string;
  sourceUrl?: string;
  updatedAt: string;
}

export interface LocalizedProjectRecord {
  en: Project;
  ar?: Partial<Project>;
}

export interface Language {
  slug: string;
  title: string;
  description: string;
  aboutDescription?: string;
  icon: string;
  insights: AccordionItem[];
  interviewQuestions: AccordionItem[];
  roadmap?: RoadmapStep[];
  roadmapUrl?: string;
  versions?: Version[];
}

export interface Framework {
  slug: string;
  title: string;
  description: string;
  aboutDescription?: string;
  icon: string;
  insights: AccordionItem[];
  interviewQuestions: AccordionItem[];
  roadmap?: RoadmapStep[];
  roadmapUrl?: string;
  versions?: Version[];
}
