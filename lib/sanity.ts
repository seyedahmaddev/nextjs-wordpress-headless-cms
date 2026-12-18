import "server-only";

import { createClient } from "@sanity/client";
import type { PortableTextBlock } from "@portabletext/react";
import {
  getSanitySlugCandidates,
  normalizeSanitySlug,
} from "@/lib/sanity-slug";

const projectId = process.env.SANITY_PROJECT_ID || "2pzbpxyu";
const dataset = process.env.SANITY_DATASET || "production";
const sanityReadToken = process.env.SANITY_API_READ_TOKEN;

export const sanityClient = createClient({
  projectId,
  dataset,
  apiVersion: "2025-08-15",
  useCdn: !sanityReadToken,
  ...(sanityReadToken ? { token: sanityReadToken } : {}),
});

export interface SanityOption {
  id: string;
  name: string;
  slug: string;
}

export interface SanityImage {
  url: string;
  width?: number;
  height?: number;
}

export interface SanityImageBlock {
  _type: "image";
  _key: string;
  asset?: SanityImage;
}

export interface SanityExternalImageBlock {
  _type: "externalImage";
  _key: string;
  url?: string;
}

export type PortableTextValue = Array<
  | PortableTextBlock
  | SanityImageBlock
  | SanityExternalImageBlock
  | { _type: string; _key: string }
>;

export interface SanityPost {
  _id: string;
  title: string;
  slug: string;
  date?: string;
  modified?: string;
  excerpt?: string;
  content?: PortableTextValue;
  featuredImage?: SanityImage;
  author?: SanityOption;
  categories: SanityOption[];
  tags: SanityOption[];
}

function normalizePostSlugs(posts: SanityPost[]): SanityPost[] {
  return posts.map((post) => ({
    ...post,
    slug: normalizeSanitySlug(post.slug),
  }));
}

const postFilters = `defined(slug.current)
  && (!defined($author) || author._ref == $author)
  && (!defined($category) || $category in categories[]._ref)
  && (!defined($tagId) || $tagId in tags[]._ref)
  && (!defined($search) || title match $search || pt::text(excerpt) match $search)`;

const postProjectionFields = `
  _id,
  title,
  "slug": slug.current,
  date,
  modified,
  "excerpt": pt::text(excerpt),
  "featuredImage": featuredMedia.asset->{url, "width": metadata.dimensions.width, "height": metadata.dimensions.height},
  "author": author->{"id": _id, name, "slug": slug.current},
  "categories": array::compact(coalesce(categories[]->{"id": _id, name, "slug": slug.current}, [])),
  "tags": array::compact(coalesce(tags[]->{"id": _id, name, "slug": slug.current}, []))`;
const postProjection = `{${postProjectionFields}}`;

const relatedPostsQuery = `*[
  _type == "post" &&
  defined(slug.current) &&
  _id != $postId &&
  (
    count(categories[_ref in $categoryIds]) > 0 ||
    count(tags[_ref in $tagIds]) > 0
  )
]{
  ${postProjectionFields},
  "relevance": count(categories[_ref in $categoryIds]) * 2 + count(tags[_ref in $tagIds])
} | order(relevance desc, date desc)[0...3]`;

function getQueryParams(
  filters: { author?: string; category?: string; tag?: string; search?: string } = {},
) {
  const search = filters.search?.trim();
  return {
    author: filters.author || null,
    category: filters.category || null,
    tagId: filters.tag || null,
    search: search ? `*${search}*` : null,
  };
}

export async function getPostsPaginated(
  page = 1,
  perPage = 9,
  filters?: { author?: string; category?: string; tag?: string; search?: string },
) {
  const safePage = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const safePerPage =
    Number.isSafeInteger(perPage) && perPage > 0 ? Math.min(perPage, 100) : 9;
  const start = (safePage - 1) * safePerPage;
  const end = start + safePerPage;
  const params = getQueryParams(filters);

  const [posts, total] = await Promise.all([
    sanityClient.fetch<SanityPost[]>(
      `*[_type == "post" && ${postFilters}] | order(date desc)[${start}...${end}] ${postProjection}`,
      params,
      { next: { revalidate: 3600, tags: ["sanity-posts"] } },
    ),
    sanityClient.fetch<number>(
      `count(*[_type == "post" && ${postFilters}])`,
      params,
      { next: { revalidate: 3600, tags: ["sanity-posts"] } },
    ),
  ]);

  return {
    data: normalizePostSlugs(posts),
    total,
    totalPages: Math.ceil(total / safePerPage),
  };
}

export async function getRecentPosts(limit = 3) {
  const safeLimit = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 100) : 3;
  const posts = await sanityClient.fetch<SanityPost[]>(
    `*[_type == "post" && defined(slug.current)] | order(date desc)[0...${safeLimit}] ${postProjection}`,
    {},
    { next: { revalidate: 3600, tags: ["sanity-posts"] } },
  );
  return normalizePostSlugs(posts);
}

export async function getRelatedPosts(
  post: Pick<SanityPost, "_id" | "categories" | "tags">,
) {
  const recentPostsExcludingCurrent = async () => {
    const recentPosts = await getRecentPosts(4);
    return recentPosts.filter((relatedPost) => relatedPost._id !== post._id).slice(0, 3);
  };
  const categoryIds = post.categories.map(({ id }) => id);
  const tagIds = post.tags.map(({ id }) => id);

  if (categoryIds.length === 0 && tagIds.length === 0) {
    return recentPostsExcludingCurrent();
  }

  const relatedPosts = await sanityClient.fetch<
    Array<SanityPost & { relevance: number }>
  >(
    relatedPostsQuery,
    {
      postId: post._id,
      categoryIds,
      tagIds,
    },
    { next: { revalidate: 3600, tags: ["sanity-posts"] } },
  );

  if (relatedPosts.length > 0) {
    return normalizePostSlugs(
      relatedPosts.slice(0, 3).map(({ relevance: _relevance, ...relatedPost }) => relatedPost),
    );
  }

  return recentPostsExcludingCurrent();
}

export async function getPostBySlug(slug: string) {
  const post = await sanityClient.fetch<SanityPost | null>(
    `*[_type == "post" && slug.current in $slugs][0]{
      _id,
      title,
      "slug": slug.current,
      date,
      modified,
      "excerpt": coalesce(pt::text(excerpt), pt::text(content), ""),
      content[]{..., "asset": asset->{url, "width": metadata.dimensions.width, "height": metadata.dimensions.height}},
      "featuredImage": featuredMedia.asset->{url, "width": metadata.dimensions.width, "height": metadata.dimensions.height},
      "author": author->{"id": _id, name, "slug": slug.current},
      "categories": array::compact(coalesce(categories[]->{"id": _id, name, "slug": slug.current}, [])),
      "tags": array::compact(coalesce(tags[]->{"id": _id, name, "slug": slug.current}, []))
    }`,
    { slugs: getSanitySlugCandidates(slug) },
    { next: { revalidate: 3600, tags: ["sanity-posts"] } },
  );
  return post
    ? { ...post, slug: normalizeSanitySlug(post.slug) }
    : null;
}

export async function getAllPostSlugs() {
  const slugs = await sanityClient.fetch<string[]>(
    '*[_type == "post" && defined(slug.current)].slug.current',
    {},
    { next: { revalidate: 3600, tags: ["sanity-posts"] } },
  );
  return slugs.map((slug) => ({ slug: normalizeSanitySlug(slug) }));
}

export async function getPostOptions() {
  const [authors, categories, tags] = await Promise.all([
    sanityClient.fetch<SanityOption[]>(
      '*[_type == "author"] | order(name asc){ "id": _id, name, "slug": slug.current }',
      {},
      { next: { revalidate: 3600, tags: ["sanity-authors"] } },
    ),
    sanityClient.fetch<SanityOption[]>(
      '*[_type == "category"] | order(name asc){ "id": _id, name, "slug": slug.current }',
      {},
      { next: { revalidate: 3600, tags: ["sanity-categories"] } },
    ),
    sanityClient.fetch<SanityOption[]>(
      '*[_type == "tag"] | order(name asc){ "id": _id, name, "slug": slug.current }',
      {},
      { next: { revalidate: 3600, tags: ["sanity-tags"] } },
    ),
  ]);

  return { authors, categories, tags };
}

export async function getAllPostsForSitemap() {
  const posts = await sanityClient.fetch<{ slug: string; modified?: string }[]>(
    '*[_type == "post" && defined(slug.current)]{"slug": slug.current, modified}',
    {},
    { next: { revalidate: 3600, tags: ["sanity-posts"] } },
  );
  return posts.map((post) => ({
    ...post,
    slug: normalizeSanitySlug(post.slug),
  }));
}
