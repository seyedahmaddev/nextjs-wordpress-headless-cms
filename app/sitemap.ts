import { MetadataRoute } from "next";
import { getAllPages } from "@/lib/wordpress";
import { getAllPostsForSitemap } from "@/lib/sanity";
import { siteConfig } from "@/site.config";
import { getSanityPostPath } from "@/lib/sanity-slug";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, pages] = await Promise.all([
    getAllPostsForSitemap(),
    getAllPages(),
  ]);

  const staticUrls: MetadataRoute.Sitemap = [
    {
      url: siteConfig.site_domain,
      changeFrequency: "yearly",
      priority: 1,
    },
  ];

  const postUrls: MetadataRoute.Sitemap = posts.map((post) => ({
    url: new URL(getSanityPostPath(post.slug), siteConfig.site_domain).toString(),
    ...(post.modified ? { lastModified: new Date(post.modified) } : {}),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const pageUrls: MetadataRoute.Sitemap = pages.map((page) => ({
    url: `${siteConfig.site_domain}/pages/${page.slug}`,
    lastModified: new Date(page.modified),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [...staticUrls, ...postUrls, ...pageUrls];
}
