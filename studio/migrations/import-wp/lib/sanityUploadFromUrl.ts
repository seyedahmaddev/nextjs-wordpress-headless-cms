import type {SanityClient, SanityImageAssetDocument, UploadClientConfig} from '@sanity/client'

import {BASE_URL} from '../constants'

const maxImageBytes = 25 * 1024 * 1024

export async function sanityUploadFromUrl(
  url: string,
  client: SanityClient,
  metadata: UploadClientConfig,
  redirectsLeft = 3,
): Promise<SanityImageAssetDocument> {
  const imageUrl = new URL(url)
  const wordpressHost = new URL(BASE_URL).hostname
  if (
    (imageUrl.protocol !== 'http:' && imageUrl.protocol !== 'https:') ||
    imageUrl.hostname !== wordpressHost
  ) {
    throw new Error(`WordPress image URL is not allowed: ${url}`)
  }

  const response = await fetch(imageUrl, {
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  })

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location')
    if (!location || redirectsLeft === 0) {
      throw new Error(`WordPress image redirect limit reached for ${url}`)
    }

    return sanityUploadFromUrl(
      new URL(location, imageUrl).href,
      client,
      metadata,
      redirectsLeft - 1,
    )
  }

  if (!response.ok) {
    throw new Error(`Failed to download WordPress image ${url} (${response.status})`)
  }

  const contentLength = Number(response.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > maxImageBytes) {
    throw new Error(`WordPress image exceeds the 25 MB limit: ${url}`)
  }

  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.byteLength > maxImageBytes) {
    throw new Error(`WordPress image exceeds the 25 MB limit: ${url}`)
  }

  return client.assets.upload('image', buffer, metadata)
}