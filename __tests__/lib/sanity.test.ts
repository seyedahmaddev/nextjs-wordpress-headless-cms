import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@sanity/client", () => ({
  createClient: () => ({ fetch: fetchMock }),
}));

import {
  getAllPostsForSitemap,
  getRelatedPosts,
  getPostsPaginated,
} from "@/lib/sanity";

describe("getRelatedPosts", () => {
  const currentPost = {
    _id: "current-post",
    categories: [{ id: "category-1", name: "Category", slug: "category" }],
    tags: [{ id: "tag-1", name: "Tag", slug: "tag" }],
  };

  beforeEach(() => {
    fetchMock.mockReset();
  });

  it("queries category and tag matches, excluding the current post and limiting to three", async () => {
    fetchMock.mockResolvedValueOnce([
      {
        _id: "related-post",
        title: "Related post",
        slug: "related-post",
        categories: [],
        tags: [],
        relevance: 3,
      },
      {
        _id: "related-post-2",
        title: "Related post 2",
        slug: "related-post-2",
        categories: [],
        tags: [],
        relevance: 2,
      },
      {
        _id: "related-post-3",
        title: "Related post 3",
        slug: "related-post-3",
        categories: [],
        tags: [],
        relevance: 1,
      },
      {
        _id: "related-post-4",
        title: "Related post 4",
        slug: "related-post-4",
        categories: [],
        tags: [],
        relevance: 1,
      },
    ]);

    const relatedPosts = await getRelatedPosts(currentPost);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("_id != $postId");
    expect(fetchMock.mock.calls[0][0]).toContain("[0...3]");
    expect(fetchMock.mock.calls[0][1]).toEqual({
      postId: "current-post",
      categoryIds: ["category-1"],
      tagIds: ["tag-1"],
    });
    expect(relatedPosts.map(({ _id }) => _id)).toEqual([
      "related-post",
      "related-post-2",
      "related-post-3",
    ]);
  });

  it("falls back to recent posts and still excludes the current post", async () => {
    fetchMock.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { _id: "current-post", title: "Current", slug: "current-post" },
      { _id: "recent-1", title: "Recent 1", slug: "recent-1" },
      { _id: "recent-2", title: "Recent 2", slug: "recent-2" },
      { _id: "recent-3", title: "Recent 3", slug: "recent-3" },
    ]);

    const relatedPosts = await getRelatedPosts(currentPost);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(relatedPosts.map(({ _id }) => _id)).toEqual([
      "recent-1",
      "recent-2",
      "recent-3",
    ]);
  });

  it("uses recent posts directly when the current post has no categories or tags", async () => {
    fetchMock.mockResolvedValueOnce([
      { _id: "current-post", title: "Current", slug: "current-post" },
      { _id: "recent-1", title: "Recent 1", slug: "recent-1" },
    ]);

    const relatedPosts = await getRelatedPosts({
      _id: "current-post",
      categories: [],
      tags: [],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(relatedPosts.map(({ _id }) => _id)).toEqual(["recent-1"]);
  });
});

describe("getPostsPaginated", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce([]).mockResolvedValueOnce(0);
  });

  it("passes null values for unset GROQ filter parameters", async () => {
    await getPostsPaginated();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      {
        author: null,
        category: null,
        tagId: null,
        search: null,
      },
      expect.any(Object),
    );
  });

  it("normalizes percent-encoded slugs before the sitemap uses them", async () => {
    const slug = "مقاله-فارسی";
    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce([
      { slug: encodeURIComponent(slug), modified: "2025-01-01" },
    ]);

    const posts = await getAllPostsForSitemap();

    expect(posts).toEqual([{ slug, modified: "2025-01-01" }]);
    expect(fetchMock.mock.calls[0][0]).toContain('_type == "post"');
  });
});
