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
  getPostsPaginated,
} from "@/lib/sanity";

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
