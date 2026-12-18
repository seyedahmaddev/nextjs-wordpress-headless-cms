import {
  getPostBySlug,
  getAllPostSlugs,
  getRelatedPosts,
  type SanityImageBlock,
  type SanityExternalImageBlock,
} from "@/lib/sanity";
import { generateContentMetadata, stripHtml } from "@/lib/metadata";
import Image from "next/image";
import { PortableText } from "@portabletext/react";

import { Section, Container, Article, Prose } from "@/components/craft";
import { badgeVariants } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/site.config";
import { PostCard } from "@/components/posts/post-card";

import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import {
  getSanityPostPath,
  normalizeSanitySlug,
} from "@/lib/sanity-slug";

function isSanityImageBlock(value: unknown): value is SanityImageBlock {
  return typeof value === "object" && value !== null && "_type" in value && value._type === "image";
}

function isSanityExternalImageBlock(value: unknown): value is SanityExternalImageBlock {
  return (
    typeof value === "object" &&
    value !== null &&
    "_type" in value &&
    value._type === "externalImage"
  );
}

function getPostDescription(excerpt?: string) {
  return (
    stripHtml(excerpt || "").replace(/\s+/g, " ").slice(0, 160) ||
    siteConfig.site_description
  );
}

export async function generateStaticParams() {
  return await getAllPostSlugs();
}

export const revalidate = 3600;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    return {};
  }

  const description = getPostDescription(post.excerpt);

  return {
    ...generateContentMetadata({
      title: post.title,
      description,
      slug: post.slug,
      image: post.featuredImage?.url,
      imageWidth: post.featuredImage?.width,
      imageHeight: post.featuredImage?.height,
      publishedTime: post.date,
      modifiedTime: post.modified,
      author: post.author?.name,
    }),
    alternates: {
      canonical: getSanityPostPath(post.slug),
    },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string; }>;
}) {
  const { slug } = await params;

  const post = await getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  if (normalizeSanitySlug(slug) !== post.slug) {
    permanentRedirect(getSanityPostPath(post.slug));
  }

  const relatedPosts = await getRelatedPosts(post);
  const date = post.date ? new Date(post.date).toLocaleDateString("fa-IR", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }) : "";
  const description = getPostDescription(post.excerpt);
  const articleUrl = new URL(
    getSanityPostPath(post.slug),
    siteConfig.site_domain,
  ).toString();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description,

    ...(post.date ? { datePublished: post.date } : {}),
    ...(post.modified ? { dateModified: post.modified } : {}),

    ...(post.featuredImage?.url
      ? { image: [post.featuredImage.url] }
      : {}),

    author: {
      "@type": "Person",
      name: "سید احمد غلامی",
      url: `${siteConfig.site_domain}/aboutme`,
    },

    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": articleUrl,
    },

    publisher: {
      "@type": "Organization",
      name: "SeyedAhmadDev",
      url: siteConfig.site_domain,
    },
  };

  return (
    <Section>
      <Container>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
          }}
        />
        <Prose>
          <h1>{post.title}</h1>
          <div className="flex justify-between items-center gap-4 text-sm mb-4">
            <h5>
              انتشار در {date}
              {post.author?.name && (
                <>
                  {" "}توسط{" "}
                  <span>
                    <Link href={`/blog?author=${post.author.id}`}>{post.author.name}</Link>
                  </span>
                </>
              )}
            </h5>

            {post.categories?.[0] && (
              <Link
                href={`/blog?category=${post.categories[0].id}`}
                className={cn(
                  badgeVariants({ variant: "outline" }),
                  "no-underline!"
                )}
              >
                {post.categories[0].name}
              </Link>
            )}
          </div>
          {post.featuredImage?.url && (
            <div className="my-12 flex items-center justify-center border rounded-lg bg-accent/25">
              <Image
                className="w-full h-auto max-w-full object-contain"
                src={post.featuredImage.url}
                alt={post.title}
                width={post.featuredImage.width || 1200}
                height={post.featuredImage.height || 500}
                priority
              />
            </div>
          )}
        </Prose>

        <Article
          className="
            [&_img]:max-w-full
            [&_img]:h-auto
            [&_img]:object-contain
            [&_figure]:max-w-full
            [&_figure]:h-auto
            [&_figure_img]:w-full
            [&_figure_img]:h-auto
          "
        >
          <PortableText
            value={post.content || []}
            components={{
              types: {
                image: ({ value }) => {
                  if (!isSanityImageBlock(value)) return null;
                  const image = value;
                  if (!image.asset?.url) return null;
                  return (
                    <Image
                      src={image.asset.url}
                      alt=""
                      width={image.asset.width || 1200}
                      height={image.asset.height || 800}
                      className="my-8 h-auto max-w-full rounded-lg"
                    />
                  );
                },
                externalImage: ({ value }) => {
                  if (!isSanityExternalImageBlock(value)) return null;
                  const image = value;
                  if (!image.url || !image.url.startsWith("https://")) return null;
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image.url}
                      alt=""
                      className="my-8 h-auto max-w-full rounded-lg"
                      loading="lazy"
                    />
                  );
                },
              },
            }}
          />
        </Article>
        {relatedPosts.length > 0 && (
          <section className="mt-16" aria-labelledby="related-posts-title">
            <h2 id="related-posts-title" className="mb-6 text-2xl font-semibold">
              مطالب مرتبط
            </h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {relatedPosts.map((relatedPost) => (
                <PostCard key={relatedPost._id} post={relatedPost} />
              ))}
            </div>
          </section>
        )}
      </Container>
    </Section>
  );
}
