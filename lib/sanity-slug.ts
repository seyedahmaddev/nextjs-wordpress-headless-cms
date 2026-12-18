const MAX_DECODE_DEPTH = 2;

export function normalizeSanitySlug(slug: string): string {
  let current = slug;

  for (let depth = 0; depth < MAX_DECODE_DEPTH; depth += 1) {
    if (!current.includes("%")) break;

    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      if (decoded.includes("/") || decoded.includes("\\")) break;
      current = decoded;
    } catch {
      break;
    }
  }

  return current.normalize("NFC");
}

export function getSanityPostPath(slug: string): string {
  return `/${encodeURIComponent(normalizeSanitySlug(slug))}`;
}

export interface SanitySlugDocument {
  _id: string;
  title?: string;
  slug: string;
}

export interface SanitySlugMigrationPlan {
  changes: Array<SanitySlugDocument & { destination: string }>;
  conflicts: Array<{ documentId: string; slug: string; conflictingDocumentId: string }>;
}

export function planSanitySlugMigration(
  documents: SanitySlugDocument[],
): SanitySlugMigrationPlan {
  const ownersByCanonicalSlug = new Map<string, SanitySlugDocument[]>();
  for (const document of documents) {
    const canonicalSlug = normalizeSanitySlug(document.slug);
    const owners = ownersByCanonicalSlug.get(canonicalSlug) ?? [];
    owners.push(document);
    ownersByCanonicalSlug.set(canonicalSlug, owners);
  }

  const changes: SanitySlugMigrationPlan["changes"] = [];
  const conflicts: SanitySlugMigrationPlan["conflicts"] = [];

  for (const document of documents) {
    const destination = normalizeSanitySlug(document.slug);
    if (!document.slug.includes("%") || destination === document.slug) continue;

    if (destination.includes("/")) {
      conflicts.push({
        documentId: document._id,
        slug: destination,
        conflictingDocumentId: "invalid path segment",
      });
      continue;
    }

    const conflictingDocument = ownersByCanonicalSlug
      .get(destination)
      ?.find((owner) => owner._id !== document._id);
    if (conflictingDocument) {
      conflicts.push({
        documentId: document._id,
        slug: destination,
        conflictingDocumentId: conflictingDocument._id,
      });
      continue;
    }

    changes.push({ ...document, destination });
  }

  return { changes, conflicts };
}

export function getSanitySlugCandidates(slug: string): string[] {
  const decodedSlugs = new Set([slug]);
  let current = slug;
  for (let depth = 0; depth < MAX_DECODE_DEPTH; depth += 1) {
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      decodedSlugs.add(decoded);
      current = decoded;
    } catch {
      break;
    }
  }

  const candidates = new Set(decodedSlugs);
  for (const value of decodedSlugs) {
    const encoded = encodeURIComponent(value);
    candidates.add(encoded);
    candidates.add(encoded.toLowerCase());
  }

  return [...candidates];
}

export function getSanityDocumentIdCandidates(documentId?: string): string[] {
  if (!documentId) return [];

  const publishedId = documentId.replace(/^drafts\./, "");
  return [publishedId, `drafts.${publishedId}`];
}
