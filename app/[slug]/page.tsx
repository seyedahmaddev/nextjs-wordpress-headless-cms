import {
  getPostBySlug,
  getAllPostSlugs,
  type SanityImageBlock,
  type SanityExternalImageBlock,
} from "@/lib/sanity";
import { generateContentMetadata, stripHtml } from "@/lib/metadata";
import Image from "next/image";
import { PortableText } from "@portabletext/react";

import { Section, Container, Article, Prose } from "@/components/craft";
import { badgeVariants } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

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

  return generateContentMetadata({
    title: post.title,
    description: stripHtml(post.excerpt || ""),
    slug: post.slug,
  });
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

  const date = post.date ? new Date(post.date).toLocaleDateString("fa-IR", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }) : "";

  return (
    <Section>
      <Container>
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

            {post.categories[0] && (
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
      </Container>
    </Section>
  );
}
