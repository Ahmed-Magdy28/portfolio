import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Projects } from "../../pages/Projects";
import { readSiteContent } from "../../lib/content.server";
import { readProjectsManifest } from "../../lib/projects-store.server";

interface CategoryPageProps {
  params: Promise<{ category: string }>;
}

export async function generateStaticParams() {
  const { projectCategories } = await readSiteContent("en");
  return projectCategories
    .filter((c) => !c.isHidden)
    .map((c) => ({ category: c.id }));
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { category } = await params;
  const { projectCategories } = await readSiteContent("en");
  const match = projectCategories.find((c) => c.id === category);

  if (!match) {
    return { title: "Projects" };
  }

  return {
    title: `${match.nameEn} Projects`,
    description: `Explore ${match.nameEn} projects, client portals, and engineering case studies by Ahmed Magdy.`,
    alternates: {
      canonical: `/projects/${match.id}`,
    },
  };
}

export default async function CategoryProjectsPage({
  params,
}: CategoryPageProps) {
  const { category } = await params;
  const { projectCategories } = await readSiteContent("en");
  const matchedCategory = projectCategories.find((c) => c.id === category);

  if (!matchedCategory) {
    // Support legacy /projects/[id] URLs by redirecting to /projects/[category]/[projectname]
    const manifest = await readProjectsManifest();
    const legacyProject = manifest.find((p) => p.slug === category);
    if (legacyProject) {
      redirect(`/projects/${legacyProject.primaryCategory}/${legacyProject.slug}`);
    }
    notFound();
  }

  return <Projects initialCategoryId={matchedCategory.id} />;
}
