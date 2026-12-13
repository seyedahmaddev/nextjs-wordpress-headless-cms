import {uuid} from '@sanity/uuid'
import {decode} from 'html-entities'
import pLimit from 'p-limit'
import type {SanityClient} from 'sanity'
import type {WP_REST_API_Post} from 'wp-types'

import type {Post} from '../../../sanity.types'
import {htmlToBlockContent} from './htmlToBlockContent'
import {sanityIdToImageReference} from './sanityIdToImageReference'
import {sanityUploadFromUrl} from './sanityUploadFromUrl'
import {syncWordPressDocument} from './syncWordPressDocument'
import {wpImageFetch} from './wpImageFetch'

type EmbeddedWpAuthor = {
  id: number
  name: string
  slug: string
  url?: string
  description?: string
}

type EmbeddedWpTerm = {
  id: number
  name: string
  slug: string
  taxonomy: string
}

// Remove these keys because they'll be created by Content Lake
type StagedPost = Omit<Post, '_createdAt' | '_updatedAt' | '_rev'>

const featuredImageLimit = pLimit(2)

export async function transformToPost(
  wpDoc: WP_REST_API_Post,
  client: SanityClient,
  existingImages: Record<number, string> = {},
  dryRun = false,
  relatedDocuments = new Map<string, Promise<string | undefined>>(),
): Promise<StagedPost> {
  const doc: StagedPost = {
    _id: `post-${wpDoc.id}`,
    _type: 'post',
    title: decode(wpDoc.title.rendered),
    slug: {
      _type: 'slug',
      current: wpDoc.slug,
    },
    date: wpDoc.date,
    modified: wpDoc.modified,
    sticky: wpDoc.sticky ?? false,
  }

  if (wpDoc.content?.rendered) {
    doc.content = await htmlToBlockContent(wpDoc.content.rendered, client, existingImages, dryRun)
  }

  if (wpDoc.excerpt?.rendered) {
    doc.excerpt = await htmlToBlockContent(wpDoc.excerpt.rendered, client, existingImages, dryRun)
  }

  const embeddedAuthors = wpDoc._embedded?.author as EmbeddedWpAuthor[] | undefined
  const author = embeddedAuthors?.find((embeddedAuthor) => embeddedAuthor.id === wpDoc.author)
  if (author) {
    const authorId = await syncWordPressDocument(
      client,
      'author',
      author.id,
      {
        name: decode(author.name),
        slug: {_type: 'slug', current: author.slug},
        ...(author.url ? {url: author.url} : {}),
        ...(author.description ? {description: author.description} : {}),
      },
      dryRun,
      relatedDocuments,
    )
    if (authorId) {
      doc.author = {_type: 'reference', _ref: authorId}
    }
  } else if (wpDoc.author) {
    throw new Error(`WordPress author ${wpDoc.author} was not embedded in post ${wpDoc.id}`)
  }

  const embeddedTermGroups = wpDoc._embedded?.['wp:term'] as EmbeddedWpTerm[][] | undefined
  const terms = embeddedTermGroups?.flat() ?? []
  const categories = await Promise.all(
    (wpDoc.categories ?? []).map(async (wordpressId) => {
      const term = terms.find(({id, taxonomy}) => id === wordpressId && taxonomy === 'category')
      if (!term) {
        throw new Error(
          `WordPress category ${wordpressId} was not embedded in post ${wpDoc.id}`,
        )
      }

      const categoryId = await syncWordPressDocument(
        client,
        'category',
        term.id,
        {
          name: decode(term.name),
          slug: {_type: 'slug', current: term.slug},
        },
        dryRun,
        relatedDocuments,
      )

      return categoryId ? {_key: uuid(), _type: 'reference' as const, _ref: categoryId} : undefined
    }),
  )
  if (wpDoc.categories) {
    doc.categories = categories.filter((category) => category !== undefined)
  }

  const tags = await Promise.all(
    (wpDoc.tags ?? []).map(async (wordpressId) => {
      const term = terms.find(({id, taxonomy}) => id === wordpressId && taxonomy === 'post_tag')
      if (!term) {
        throw new Error(`WordPress tag ${wordpressId} was not embedded in post ${wpDoc.id}`)
      }

      const tagId = await syncWordPressDocument(
        client,
        'tag',
        term.id,
        {
          name: decode(term.name),
          slug: {_type: 'slug', current: term.slug},
        },
        dryRun,
        relatedDocuments,
      )

      return tagId ? {_key: uuid(), _type: 'reference' as const, _ref: tagId} : undefined
    }),
  )
  if (wpDoc.tags) {
    doc.tags = tags.filter((tag) => tag !== undefined)
  }

  if (wpDoc.featured_media) {
    const existingImageId = existingImages[wpDoc.featured_media]
    if (existingImageId) {
      doc.featuredMedia = sanityIdToImageReference(existingImageId)
    } else if (!dryRun) {
      const imageId = wpDoc.featured_media
      const image = await featuredImageLimit(async () => {
        const metadata = await wpImageFetch(imageId)
        if (!metadata?.source?.url) {
          console.warn(
            `Skipping unavailable featured image ${imageId} for WordPress post ${wpDoc.id}`,
          )
          return undefined
        }

        return sanityUploadFromUrl(metadata.source.url, client, metadata)
      })
      if (image) {
        existingImages[wpDoc.featured_media] = image._id
        doc.featuredMedia = sanityIdToImageReference(image._id)
      }
    }
  }

  return doc
}  