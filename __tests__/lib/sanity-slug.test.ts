import { describe, expect, it } from "vitest";
import {
  getSanityDocumentIdCandidates,
  getSanityPostPath,
  getSanitySlugCandidates,
  normalizeSanitySlug,
  planSanitySlugMigration,
} from "@/lib/sanity-slug";

describe("getSanityDocumentIdCandidates", () => {
  it("excludes both published and draft versions of the current document", () => {
    expect(getSanityDocumentIdCandidates("drafts.post-123")).toEqual([
      "post-123",
      "drafts.post-123",
    ]);
    expect(getSanityDocumentIdCandidates("post-123")).toEqual([
      "post-123",
      "drafts.post-123",
    ]);
    expect(getSanityDocumentIdCandidates()).toEqual([]);
  });
});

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

  it("normalizes percent-encoded Persian slugs and emits one encoded path", () => {
    const slug = "بهترین-الگوها-برای-ساخت-کامپوننتهای";
    const encoded = encodeURIComponent(slug);

    expect(normalizeSanitySlug(encoded)).toBe(slug);
    expect(normalizeSanitySlug(encodeURIComponent(encoded))).toBe(slug);
    expect(getSanityPostPath(encoded)).toBe(`/${encoded}`);
  });

  it("leaves malformed percent sequences unchanged", () => {
    expect(normalizeSanitySlug("invalid-%slug")).toBe("invalid-%slug");
    expect(normalizeSanitySlug("%2Fprivate")).toBe("%2Fprivate");
  });

  it("plans Unicode migration while reporting slug collisions", () => {
    const encodedSlug = encodeURIComponent("مقاله-فارسی");
    const plan = planSanitySlugMigration([
      { _id: "post-encoded", slug: encodedSlug },
      { _id: "post-unicode", slug: "مقاله-فارسی" },
      { _id: "post-other", slug: encodeURIComponent("پست-دیگر") },
    ]);

    expect(plan.changes).toEqual([
      {
        _id: "post-other",
        slug: encodeURIComponent("پست-دیگر"),
        destination: "پست-دیگر",
      },
    ]);
    expect(plan.conflicts).toEqual([
      {
        documentId: "post-encoded",
        slug: "مقاله-فارسی",
        conflictingDocumentId: "post-unicode",
      },
    ]);
  });
});
