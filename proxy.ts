import { createClient } from "@sanity/client";
import { NextResponse, type NextRequest } from "next/server";
import {
  getSanityPostPath,
  getSanitySlugCandidates,
  normalizeSanitySlug,
} from "@/lib/sanity-slug";
import type { SanityRedirect } from "@/lib/sanity-redirects";

const sanityClient = createClient({
  projectId: process.env.SANITY_PROJECT_ID || "2pzbpxyu",
  dataset: process.env.SANITY_DATASET || "production",
  apiVersion: "2025-08-15",
  useCdn: false,
  ...(process.env.SANITY_API_READ_TOKEN
    ? { token: process.env.SANITY_API_READ_TOKEN }
    : {}),
});

async function getSanityRedirect(slug: string) {
  return sanityClient.fetch<SanityRedirect | null>(
    `*[_type == "redirect" && isActive != false && source in $sources][0]{
      _id,
      source,
      destination,
      status,
      isActive
    }`,
    { sources: getSanitySlugCandidates(slug) },
    { next: { revalidate: 300, tags: ["sanity-redirects"] } },
  );
}

const reservedPaths = new Set([
  "aboutme",
  "admin",
  "api",
  "authors",
  "blog",
  "categories",
  "deployment-frontend",
  "frontendui",
  "pages",
  "services",
  "tags",
  "مشاوره-طراحی-سایت",
]);

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const parts = pathname.split("/").filter(Boolean);

  if (
    parts.length !== 1 ||
    reservedPaths.has(parts[0].toLowerCase()) ||
    parts[0].includes(".")
  ) {
    return NextResponse.next();
  }

  const redirect = await getSanityRedirect(parts[0]);
  if (!redirect) {
    const canonicalPath = getSanityPostPath(parts[0]);
    if (canonicalPath !== pathname) {
      return NextResponse.redirect(
        new URL(canonicalPath, request.url),
        308,
      );
    }
    return NextResponse.next();
  }

  if (
    typeof redirect.source !== "string" ||
    typeof redirect.destination !== "string" ||
    !redirect.source ||
    !redirect.destination ||
    redirect.destination.includes("/") ||
    (redirect.status !== 301 && redirect.status !== 308)
  ) {
    console.error("Invalid Sanity redirect document", redirect._id);
    return new Response("Invalid redirect configuration", { status: 500 });
  }

  const destinationPath = getSanityPostPath(
    normalizeSanitySlug(redirect.destination),
  );
  if (destinationPath === pathname) {
    console.error("Sanity redirect points to its own source", redirect._id);
    return new Response("Invalid redirect configuration", { status: 500 });
  }

  return NextResponse.redirect(
    new URL(destinationPath, request.url),
    redirect.status,
  );
}

export const config = {
  matcher: ["/:slug"],
};
