import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
}));

vi.mock("@sanity/client", () => ({
  createClient: () => ({ fetch: mocks.fetch }),
}));

describe("Next.js Sanity redirect proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the status stored in Sanity and canonicalizes Persian destination URLs", async () => {
    mocks.fetch.mockResolvedValue({
      _id: "redirect-1",
      source: "%d8%a7%d8%b3%d9%84%d8%a7%da%af-%d9%82%d8%af%db%8c%d9%85",
      destination: "مقاله-جدید",
      status: 301,
      isActive: true,
    });
    const { proxy } = await import("@/proxy");

    const response = await proxy(
      new NextRequest(
        "https://example.test/%25d8%25a7%25d8%25b3%25d9%2584%25d8%25a7%25da%25af-%25d9%2582%25d8%25af%25db%258c%25d9%2585",
      ),
    );

    expect(response.status).toBe(301);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe(
      `/${encodeURIComponent("مقاله-جدید")}`,
    );
  });

  it("does not query Sanity for reserved top-level routes", async () => {
    const { proxy } = await import("@/proxy");

    const response = await proxy(new NextRequest("https://example.test/blog"));

    expect(response.status).toBe(200);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("canonicalizes a double-encoded Persian path without redirecting canonical URLs", async () => {
    mocks.fetch.mockResolvedValue(null);
    const { proxy } = await import("@/proxy");
    const slug = "مقاله-فارسی";
    const encoded = encodeURIComponent(slug);

    const canonicalResponse = await proxy(
      new NextRequest(`https://example.test/${encoded}`),
    );
    const legacyResponse = await proxy(
      new NextRequest(`https://example.test/${encodeURIComponent(encoded)}`),
    );

    expect(canonicalResponse.status).toBe(200);
    expect(legacyResponse.status).toBe(308);
    expect(new URL(legacyResponse.headers.get("location") ?? "").pathname).toBe(
      `/${encoded}`,
    );
  });
});
