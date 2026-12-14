import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@sanity/client", () => ({
  createClient: () => ({ fetch: fetchMock }),
}));

import { getPostsPaginated } from "@/lib/sanity";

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
});
