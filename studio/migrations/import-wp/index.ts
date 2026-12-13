import {createClient} from '@sanity/client'
import pLimit from 'p-limit'
import {at, createIfNotExists, defineMigration, patch, set} from 'sanity/migrate'
import type {WP_REST_API_Post, WP_REST_API_Term} from 'wp-types'

import {getDataTypes} from './lib/getDataTypes'
import {sanityFetchImages} from './lib/sanityFetchImages'
import {transformToPost} from './lib/transformToPost'
import {wpDataTypeFetch} from './lib/wpDataTypeFetch'

const limit = pLimit(5)

export default defineMigration({
  title: 'Import WP JSON data',

  async *migrate(docs, context) {
    const client = createClient(context.client.config())
    const existingImages = await sanityFetchImages(client)
    const relatedDocuments = new Map<string, Promise<string | undefined>>()
    const {wpType} = getDataTypes(process.argv)
    let page = 1
    let totalPages = 1

    while (page <= totalPages) {
      const {data: wpData, totalPages: reportedTotalPages} = await wpDataTypeFetch(wpType, page)
      totalPages = reportedTotalPages

      if (!Array.isArray(wpData) || wpData.length === 0) {
        break
      }

      const stagedDocs = await Promise.all(
        wpData.map((wpDoc) =>
          limit(async () => {
            if (wpType === 'posts') {
              return transformToPost(
                wpDoc as WP_REST_API_Post,
                client,
                existingImages,
                context.dryRun,
                relatedDocuments,
              )
            }

            if (wpType === 'pages') {
              wpDoc = wpDoc as WP_REST_API_Post
            } else if (wpType === 'categories' || wpType === 'tags') {
              wpDoc = wpDoc as WP_REST_API_Term
            }

            throw new Error(`Unhandled WordPress type: ${wpType}`)
          }),
        ),
      )

      yield stagedDocs.flatMap((doc) => {
        const patches = [
          at('title', set(doc.title)),
          at('slug', set(doc.slug)),
          at('date', set(doc.date)),
          at('modified', set(doc.modified)),
          at('sticky', set(doc.sticky)),
          ...(doc.content ? [at('content', set(doc.content))] : []),
          ...(doc.excerpt ? [at('excerpt', set(doc.excerpt))] : []),
          ...(doc.author ? [at('author', set(doc.author))] : []),
          ...(doc.categories ? [at('categories', set(doc.categories))] : []),
          ...(doc.tags ? [at('tags', set(doc.tags))] : []),
          ...(doc.featuredMedia ? [at('featuredMedia', set(doc.featuredMedia))] : []),
        ]

        return [createIfNotExists(doc), patch(doc._id, patches)]
      })

      page++
    }
  },
})
