export function getSanitySlugCandidates(slug: string): string[] {
  const decodedSlugs = new Set([slug]);
  let current = slug;
  for (let depth = 0; depth < 2; depth += 1) {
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
