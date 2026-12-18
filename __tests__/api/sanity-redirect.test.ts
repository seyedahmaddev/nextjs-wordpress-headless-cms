import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => {
  class RedirectConflictError extends Error {}

  return {
    createClient: vi.fn(),
    isValidSignature: vi.fn(),
    recordPostSlugChange: vi.fn(),
    revalidateTag: vi.fn(),
    RedirectConflictError,
  };
});

vi.mock("@sanity/client", () => ({
  createClient: mocks.createClient,
}));

vi.mock("@sanity/webhook", () => ({
  isValidSignature: mocks.isValidSignature,
  SIGNATURE_HEADER_NAME: "sanity-webhook-signature",
}));

vi.mock("next/cache", () => ({
  revalidateTag: mocks.revalidateTag,
}));

vi.mock("@/lib/sanity-redirects", () => ({
  recordPostSlugChange: mocks.recordPostSlugChange,
  RedirectConflictError: mocks.RedirectConflictError,
}));

function createRequest(
  payload: Record<string, unknown>,
  signature = "valid-signature",
) {
  return new NextRequest("https://example.test/api/sanity/redirect", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: { "sanity-webhook-signature": signature },
  });
}

describe("POST /api/sanity/redirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SANITY_REDIRECT_WEBHOOK_SECRET", "test-secret");
    vi.stubEnv("SANITY_API_WRITE_TOKEN", "test-write-token");
    mocks.isValidSignature.mockResolvedValue(true);
    mocks.createClient.mockReturnValue({});
    mocks.recordPostSlugChange.mockResolvedValue(true);
  });

  it("rejects requests with an invalid signature", async () => {
    mocks.isValidSignature.mockResolvedValue(false);
    const { POST } = await import("@/app/api/sanity/redirect/route");

    const response = await POST(
      createRequest({ _id: "post-1", oldSlug: "old", newSlug: "new" }),
    );

    expect(response.status).toBe(401);
    expect(mocks.recordPostSlugChange).not.toHaveBeenCalled();
  });

  it("records the old slug and invalidates post and redirect caches", async () => {
    const { POST } = await import("@/app/api/sanity/redirect/route");

    const response = await POST(
      createRequest({ _id: "post-1", oldSlug: "old", newSlug: "new" }),
    );

    expect(response.status).toBe(200);
    expect(mocks.recordPostSlugChange).toHaveBeenCalledWith(
      expect.any(Object),
      "post-1",
      "old",
    );
    expect(mocks.revalidateTag).toHaveBeenCalledWith("sanity-posts", {
      expire: 0,
    });
    expect(mocks.revalidateTag).toHaveBeenCalledWith("sanity-redirects", {
      expire: 0,
    });
  });

  it("returns a conflict response when the previous slug is already claimed", async () => {
    mocks.recordPostSlugChange.mockRejectedValue(
      new mocks.RedirectConflictError("duplicate source"),
    );
    const { POST } = await import("@/app/api/sanity/redirect/route");

    const response = await POST(
      createRequest({ _id: "post-1", oldSlug: "old", newSlug: "new" }),
    );

    expect(response.status).toBe(409);
  });
});
