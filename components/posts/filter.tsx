"use client";

import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { SanityOption } from "@/lib/sanity";

interface FilterPostsProps {
  authors: SanityOption[];
  tags: SanityOption[];
  categories: SanityOption[];
  selectedAuthor?: string;
  selectedTag?: string;
  selectedCategory?: string;
}

export function FilterPosts({
  authors,
  tags,
  categories,
  selectedAuthor,
  selectedTag,
  selectedCategory,
}: FilterPostsProps) {
  const router = useRouter();

  const handleFilterChange = (type: string, value: string) => {
    const newParams = new URLSearchParams(window.location.search);
    newParams.delete("page");
    newParams.delete("search");
    value === "all" ? newParams.delete(type) : newParams.set(type, value);

    const query = newParams.toString();
    router.push(query ? `/blog?${query}` : "/blog");
  };

  const handleResetFilters = () => {
    router.push("/blog");
  };

  const hasTags = tags.length > 0;
  const hasCategories = categories.length > 0;
  const hasAuthors = authors.length > 0;

  return (
    <div className="grid md:grid-cols-[1fr_1fr_1fr_0.5fr] gap-2 my-4 z-10!">
      <Select
        value={selectedTag || "all"}
        onValueChange={(value) => handleFilterChange("tag", value)}
      >
        <SelectTrigger disabled={!hasTags}>
          {hasTags ? <SelectValue placeholder="همه برچسبها" /> : "هیچ برچسبی یافت نشد"}
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">همه برچسبها</SelectItem>
          {tags.map((tag) => (
            <SelectItem key={tag.id} value={tag.id}>
              {tag.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={selectedCategory || "all"}
        onValueChange={(value) => handleFilterChange("category", value)}
      >
        <SelectTrigger disabled={!hasCategories}>
          {hasCategories ? (
            <SelectValue placeholder="همه موضوعات" />
          ) : (
            "موضوعی یافت نشد"
          )}
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">همه موضوعات</SelectItem>
          {categories.map((category) => (
            <SelectItem key={category.id} value={category.id}>
              {category.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={selectedAuthor || "all"}
        onValueChange={(value) => handleFilterChange("author", value)}
      >
        <SelectTrigger disabled={!hasAuthors} className="text-center">
          {hasAuthors ? (
            <SelectValue placeholder="همه نویسندگان" />
          ) : (
            "نویسنده ای یافت نشد"
          )}
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">همه نویسندگان</SelectItem>
          {authors.map((author) => (
            <SelectItem key={author.id} value={author.id}>
              {author.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Button variant="outline" onClick={handleResetFilters}>
        تنظیم مجدد فیلترها
      </Button>
    </div>
  );
}
