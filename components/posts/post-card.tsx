import Image from "next/image";
import Link from "next/link";

import type { SanityPost } from "@/lib/sanity";
import { getSanityPostPath } from "@/lib/sanity-slug";
import { cn } from "@/lib/utils";

export function PostCard({ post }: { post: SanityPost }) {
  const category = post.categories?.[0];
  const date = post.date
    ? new Date(post.date).toLocaleDateString("fa-IR", {
    month: "long",
    day: "numeric",
    year: "numeric",
      })
    : "";

  return (
    <Link
      href={getSanityPostPath(post.slug)}
      className={cn(
        "border p-4 bg-accent/30 rounded-lg group flex justify-between flex-col not-prose gap-8",
        "hover:bg-accent/75 transition-all"
      )}
    >
      <div className="flex flex-col gap-4">
        <div className="h-48 w-full overflow-hidden relative rounded-md border flex items-center justify-center bg-muted">
          {post.featuredImage?.url ? (
            <Image
              className="h-full w-full object-cover"
              src={post.featuredImage.url}
              alt={post.title || "تصویر پست"}
              width={400}
              height={200}
            />
          ) : (
            <div className="flex items-center justify-center w-full h-full text-muted-foreground">
              No image available
            </div>
          )}
        </div>
        <div className="text-xl text-primary font-medium group-hover:underline decoration-muted-foreground underline-offset-4 decoration-dotted transition-all">
          {post.title || "بدون عنوان"}
        </div>
        <div className="text-sm line-clamp-3">
          {post.excerpt || "خلاصه‌ای برای این نوشته ثبت نشده است."}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <hr />
        <div className="flex justify-between items-center text-xs">
          <p>{category?.name || "Uncategorized"}</p>
          <p>{date}</p>
        </div>
      </div>
    </Link>
  );
}
