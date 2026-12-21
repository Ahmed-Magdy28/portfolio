import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ProjectDetail } from "../../../pages/ProjectDetail";
import { readSiteContent } from "../../../lib/content.server";
import {
  readProjectsManifest,
  readScopedProjectRecord,
  resolveLocalizedProject,
} from "../../../lib/projects-store.server";
import { isAuthenticatedAdmin } from "../../../lib/admin-auth.server";

interface ProjectDetailPageProps {
  params: Promise<{ category: string; projectname: string }>;
}

export async function generateStaticParams() {
  const manifest = await readProjectsManifest();
  return manifest.map((entry) => ({
    category: entry.primaryCategory,
    projectname: entry.slug,
  }));
}

export async function generateMetadata({
  params,
}: ProjectDetailPageProps): Promise<Metadata> {
  const { category, projectname } = await params;
  const record = await readScopedProjectRecord(category, projectname);

  if (!record) {
    return { title: "Project Not Found" };
  }

  return {
    title: record.en.title,
    description: record.en.description,
    alternates: {
      canonical: `/projects/${category}/${projectname}`,
    },
    openGraph: {
      title: `${record.en.title} | Ahmed Magdy`,
      description: record.en.description,
      url: `/projects/${category}/${projectname}`,
      ...(record.en.image ? { images: [{ url: record.en.image }] } : {}),
    },
  };
}

export default async function ScopedProjectDetailPage({
  params,
}: ProjectDetailPageProps) {
  const { category, projectname } = await params;
  let record = await readScopedProjectRecord(category, projectname);

  // If the project belongs to multiple categories and was visited under a secondary category,
  // check manifest for its primaryCategory or secondary membership.
  if (!record) {
    const manifest = await readProjectsManifest({ includeDrafts: true });
    const match = manifest.find((m) => m.slug === projectname);
    if (match) {
      if (match.categoryIds.includes(category)) {
        record = await readScopedProjectRecord(match.primaryCategory, projectname);
      } else {
        redirect(`/projects/${match.primaryCategory}/${match.slug}`);
      }
    }
  }

  if (!record) {
    notFound();
  }

  if (record.en.status === "draft") {
    const isAdmin = await isAuthenticatedAdmin();
    if (!isAdmin) {
      notFound();
    }
  }

  const { projectCategories } = await readSiteContent("en");
  const matchedCat = projectCategories.find((c) => c.id === category);

  return (
    <ProjectDetail
      initialProjectByLocale={{
        en: resolveLocalizedProject(record, "en"),
        ar: resolveLocalizedProject(record, "ar"),
      }}
      categorySlug={category}
      categoryName={{
        en: matchedCat?.nameEn ?? category,
        ar: matchedCat?.nameAr ?? category,
      }}
    />
  );
}
