import pLimit from 'p-limit'
import type {SanityClient} from 'sanity'

type WordPressDocumentType = 'author' | 'category' | 'tag'
const syncLimit = pLimit(3)

export async function syncWordPressDocument(
  client: SanityClient,
  type: WordPressDocumentType,
  wordpressId: number,
  fields: Record<string, unknown>,
  dryRun: boolean,
  cache: Map<string, Promise<string | undefined>>,
): Promise<string | undefined> {
  const key = `${type}:${wordpressId}`
  const cached = cache.get(key)
  if (cached) {
    return cached
  }

  const pending = syncLimit(async () => {
    const existingId = await client.fetch<string | undefined>(
      '*[_type == $type && wordpressId == $wordpressId][0]._id',
      {type, wordpressId},
    )

    if (existingId) {
      if (!dryRun) {
        await client.patch(existingId).set(fields).commit()
      }
      return existingId
    }

    if (dryRun) {
      return undefined
    }

    const created = await client.create({_type: type, wordpressId, ...fields})
    return created._id
  })

  cache.set(key, pending)
  return pending
}
