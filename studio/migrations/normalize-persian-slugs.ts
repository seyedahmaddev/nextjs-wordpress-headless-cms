import { getCliClient } from 'sanity/cli'
import {
  getSanitySlugCandidates,
  planSanitySlugMigration,
  type SanitySlugDocument,
} from '../../lib/sanity-slug'
import { recordPostSlugChange } from '../../lib/sanity-redirects'

interface RedirectSource {
  source: string
  isActive?: boolean
  post?: { _ref: string }
}

const applyMigration = process.argv.includes('--apply')
const apiToken =
  process.env.SANITY_API_WRITE_TOKEN ?? process.env.SANITY_API_READ_TOKEN

if (applyMigration && !process.env.SANITY_API_WRITE_TOKEN) {
  throw new Error('SANITY_API_WRITE_TOKEN is required to apply the migration.')
}

const client = getCliClient({
  apiVersion: '2025-08-15',
  perspective: 'published',
  ...(apiToken ? { token: apiToken } : {}),
})

async function main() {
  const documents = await client.fetch<SanitySlugDocument[]>(
    '*[_type == "post" && defined(slug.current)]{_id, title, "slug": slug.current}',
  )
  const plan = planSanitySlugMigration(documents)
  const redirects = await client.fetch<RedirectSource[]>(
    '*[_type == "redirect"]{source, isActive, post}',
  )
  const redirectConflicts = plan.changes.flatMap((change) => {
    const candidates = new Set([
      ...getSanitySlugCandidates(change.slug),
      ...getSanitySlugCandidates(change.destination),
    ])
    return redirects
      .filter(
        (redirect) =>
          candidates.has(redirect.source) &&
          redirect.isActive !== false &&
          redirect.post?._ref !== change._id,
      )
      .map((redirect) => ({
        documentId: change._id,
        slug: change.destination,
        conflictingDocumentId: redirect.post?._ref ?? 'unlinked redirect',
      }))
  })

  if (plan.conflicts.length || redirectConflicts.length) {
    console.error('Slug migration stopped because of conflicts:')
    for (const conflict of [...plan.conflicts, ...redirectConflicts]) {
      console.error(
        `- ${conflict.documentId}: "${conflict.slug}" conflicts with ${conflict.conflictingDocumentId}`,
      )
    }
    throw new Error('Resolve every reported conflict before applying the migration.')
  }

  if (!plan.changes.length) {
    console.log('No percent-encoded post slugs need migration.')
    return
  }

  console.log('Slug migration preview:')
  for (const change of plan.changes) {
    console.log(`- ${change._id}: ${change.slug} -> ${change.destination}`)
  }

  if (!applyMigration) {
    console.log('Dry run only. Re-run with -- --apply to write these changes.')
    return
  }

  for (const change of plan.changes) {
    const recorded = await recordPostSlugChange(
      client,
      change._id,
      change.slug,
      change.destination,
    )
    if (!recorded) {
      throw new Error(
        `Post ${change._id} is no longer published; rerun the preview.`,
      )
    }
    console.log(`Migrated ${change._id}`)
  }
}

main().catch((error: unknown) => {
  console.error('Slug migration failed:', error)
  process.exitCode = 1;
})
