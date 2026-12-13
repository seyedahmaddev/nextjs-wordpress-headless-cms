import { describe, expect, it } from "vitest";
import { getSanitySlugCandidates } from "@/lib/sanity-slug";

describe("getSanitySlugCandidates", () => {
  it("returns raw and encoded Persian slugs without recursively encoding", () => {
    const slug = "مقاله-فارسی";
    const encoded = encodeURIComponent(slug);

    expect(getSanitySlugCandidates(slug)).toEqual([
      slug,
      encoded,
      encoded.toLowerCase(),
    ]);
  });

  it("resolves slugs encoded twice by the route", () => {
    const slug = "مقاله-فارسی";
    const encoded = encodeURIComponent(slug);
    const doubleEncoded = encodeURIComponent(encoded);

    expect(getSanitySlugCandidates(doubleEncoded)).toEqual(
      expect.arrayContaining([doubleEncoded, encoded, slug]),
    );
  });
});
