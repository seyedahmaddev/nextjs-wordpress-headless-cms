import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@sanity/client";
import {
  recordPostSlugChange,
  RedirectConflictError,
} from "@/lib/sanity-redirects";

const mocks = vi.hoisted(() => {
  const set = vi.fn();
  const patch = vi.fn((_id: string, callback: (builder: { set: typeof set }) => void) => {
    callback({ set });
    return transaction;
  });
  const create = vi.fn(() => transaction);
  const commit = vi.fn().mockResolvedValue({});
  const transaction = { patch, create, commit };
  const fetch = vi.fn();

  return { commit, create, fetch, patch, set, transaction };
});

vi.mock("@sanity/client", () => ({
  createClient: () => ({
    fetch: mocks.fetch,
    transaction: () => mocks.transaction,
  }),
}));

describe("recordPostSlugChange", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetch.mockImplementation((query: string) => {
      if (query.includes('_id == $postId')) {
        return Promise.resolve({ _id: "post-1", slug: "new-slug" });
      }
      if (query.includes("post._ref == $postId")) {
        return Promise.resolve([
          {
            _id: "redirect-oldest",
            source: "oldest-slug",
            destination: "old-slug",
            post: { _ref: "post-1" },
          },
        ]);
      }
      return Promise.resolve([]);
    });
  });

  it("flattens existing aliases and records a new alias with 308", async () => {
    const client = createClient({
      projectId: "test",
      dataset: "test",
      apiVersion: "2025-08-15",
    });

    await recordPostSlugChange(client, "post-1", "old-slug");

    expect(mocks.set).toHaveBeenCalledWith({
      destination: "new-slug",
      isActive: true,
    });
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        _type: "redirect",
        source: "old-slug",
        destination: "new-slug",
        status: 308,
        post: { _type: "reference", _ref: "post-1" },
      }),
    );
    expect(mocks.commit).toHaveBeenCalledOnce();
  });

  it("updates the post and creates the alias in the same migration transaction", async () => {
    mocks.fetch.mockImplementation((query: string) => {
      if (query.includes('_id == $postId')) {
        return Promise.resolve({ _id: "post-1", slug: "%d9%85%d9%82%d8%a7%d9%84%d9%87" });
      }
      if (query.includes("post._ref == $postId")) return Promise.resolve([]);
      return Promise.resolve([]);
    });
    const client = createClient({
      projectId: "test",
      dataset: "test",
      apiVersion: "2025-08-15",
    });

    await recordPostSlugChange(
      client,
      "post-1",
      "%d9%85%d9%82%d8%a7%d9%84%d9%87",
      "مقاله",
    );

    expect(mocks.patch).toHaveBeenCalledWith("post-1", expect.any(Function));
    expect(mocks.set).toHaveBeenCalledWith({
      "slug.current": "مقاله",
    });
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "%d9%85%d9%82%d8%a7%d9%84%d9%87",
        destination: "مقاله",
      }),
    );
  });

  it("reuses an existing redirect when a webhook delivery is retried", async () => {
    const existingRedirect = {
      _id: "redirect-old",
      source: "old-slug",
      destination: "new-slug",
      status: 308,
      isActive: true,
      post: { _ref: "post-1" },
    };
    mocks.fetch.mockImplementation((query: string) => {
      if (query.includes('_id == $postId')) {
        return Promise.resolve({ _id: "post-1", slug: "new-slug" });
      }
      if (query.includes("post._ref == $postId")) {
        return Promise.resolve([existingRedirect]);
      }
      if (query.includes("source in $slugs")) {
        return Promise.resolve([existingRedirect]);
      }
      return Promise.resolve([]);
    });
    const client = createClient({
      projectId: "test",
      dataset: "test",
      apiVersion: "2025-08-15",
    });

    await recordPostSlugChange(client, "post-1", "old-slug");

    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.commit).toHaveBeenCalledOnce();
  });

  it("rejects a conflicting post slug before writing", async () => {
    mocks.fetch.mockImplementation((query: string) => {
      if (query.includes('_id == $postId')) {
        return Promise.resolve({ _id: "post-1", slug: "new-slug" });
      }
      if (query.includes("slug.current in $slugs")) {
        return Promise.resolve([{ _id: "post-2", slug: "old-slug" }]);
      }
      return Promise.resolve([]);
    });
    const client = createClient({
      projectId: "test",
      dataset: "test",
      apiVersion: "2025-08-15",
    });

    await expect(
      recordPostSlugChange(client, "post-1", "old-slug"),
    ).rejects.toBeInstanceOf(RedirectConflictError);
    expect(mocks.commit).not.toHaveBeenCalled();
  });
});
