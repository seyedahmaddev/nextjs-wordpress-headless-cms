import type { SanityClient } from "@sanity/client";
import {
  getSanitySlugCandidates,
  normalizeSanitySlug,
} from "./sanity-slug";

export type RedirectStatus = 301 | 308;

export interface SanityRedirect {
  _id: string;
  source: string;
  destination: string;
  status: RedirectStatus;
  isActive: boolean;
  post?: { _ref: string };
}

export class RedirectConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RedirectConflictError";
  }
}

interface RedirectDocument {
  _id: string;
  source: string;
  destination: string;
  status?: RedirectStatus;
  isActive?: boolean;
  post?: { _ref: string };
}

interface PostDocument {
  _id: string;
  slug?: string;
}

export async function recordPostSlugChange(
  client: SanityClient,
  postId: string,
  sourceSlug: string,
  requestedDestination?: string,
): Promise<boolean> {
  const post = await client.fetch<PostDocument | null>(
    '*[_type == "post" && _id == $postId][0]{_id, "slug": slug.current}',
    { postId },
  );

  if (!post?.slug) {
    return false;
  }

  if (!sourceSlug || sourceSlug.includes("/")) {
    throw new RedirectConflictError("The source slug is invalid.");
  }

  const destination = normalizeSanitySlug(requestedDestination ?? post.slug);
  if (!destination || destination.includes("/")) {
    throw new RedirectConflictError("The destination slug is invalid.");
  }

  if (requestedDestination && post.slug !== sourceSlug) {
    throw new RedirectConflictError(
      "The post slug changed after the migration preview; rerun the preview.",
    );
  }

  const sourceCandidates = getSanitySlugCandidates(sourceSlug);
  const slugCandidates = [...new Set([...sourceCandidates, ...getSanitySlugCandidates(destination)])];
  const [postsAtCandidateSlugs, redirectsAtCandidateSlugs, postRedirects] =
    await Promise.all([
      client.fetch<Array<{ _id: string; slug: string }>>(
        `*[_type == "post" && slug.current in $slugs && _id != $postId]{
          _id,
          "slug": slug.current
        }`,
        { slugs: slugCandidates, postId },
      ),
      client.fetch<RedirectDocument[]>(
        '*[_type == "redirect" && source in $slugs]{_id, source, destination, status, isActive, post}',
        { slugs: slugCandidates },
      ),
      client.fetch<RedirectDocument[]>(
        '*[_type == "redirect" && post._ref == $postId]{_id, source, destination, status, isActive, post}',
        { postId },
      ),
    ]);

  if (postsAtCandidateSlugs.length) {
    throw new RedirectConflictError(
      `A different post already uses the slug "${postsAtCandidateSlugs[0].slug}".`,
    );
  }

  const conflictingRedirect = redirectsAtCandidateSlugs.find(
    (redirect) =>
      redirect.isActive !== false && redirect.post?._ref !== postId,
  );
  if (conflictingRedirect) {
    throw new RedirectConflictError(
      `The slug "${conflictingRedirect.source}" is already assigned to another redirect.`,
    );
  }

  const requestedSourceRedirect =
    redirectsAtCandidateSlugs.find(
      (redirect) =>
        redirect.source === sourceSlug && redirect.post?._ref === postId,
    ) ??
    redirectsAtCandidateSlugs.find(
      (redirect) =>
        sourceCandidates.includes(redirect.source) &&
        redirect.source !== destination &&
        redirect.post?._ref === postId,
    );
  if (
    !requestedDestination &&
    sourceSlug === destination &&
    postRedirects.length === 0
  ) {
    return true;
  }

  const transaction = client.transaction();

  if (requestedDestination) {
    transaction.patch(postId, (patch) =>
      patch.set({ "slug.current": destination }),
    );
  }

  for (const redirect of postRedirects) {
    transaction.patch(redirect._id, (patch) =>
      patch.set({
        destination,
        isActive: redirect.source !== destination,
      }),
    );
  }

  if (sourceSlug !== destination) {
    if (requestedSourceRedirect) {
      transaction.patch(requestedSourceRedirect._id, (patch) =>
        patch.set({
          destination,
          status: requestedSourceRedirect.status ?? 308,
          isActive: true,
        }),
      );
    } else {
      transaction.create({
        _type: "redirect",
        source: sourceSlug,
        destination,
        status: 308,
        post: { _type: "reference", _ref: postId },
        createdAt: new Date().toISOString(),
        isActive: true,
      });
    }
  }

  await transaction.commit();
  return true;
}
