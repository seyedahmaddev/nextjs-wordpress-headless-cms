import {BASE_URL, PER_PAGE} from '../constants'
import type {WordPressDataType, WordPressDataTypeResponses} from '../types'

export async function wpDataTypeFetch<T extends WordPressDataType>(
  type: T,
  page: number
): Promise<{data: WordPressDataTypeResponses[T]; totalPages: number}> {
  const wpApiUrl = new URL(`${BASE_URL}/${type}`)
  wpApiUrl.searchParams.set('page', page.toString())
  wpApiUrl.searchParams.set('per_page', PER_PAGE.toString())
  if (type === 'posts') {
    wpApiUrl.searchParams.set('_embed', 'author,wp:term,wp:featuredmedia')
  }

  const response = await fetch(wpApiUrl)
  if (!response.ok) {
    throw new Error(
      `WordPress API request failed for ${wpApiUrl} (${response.status} ${response.statusText})`,
    )
  }

  const totalPagesHeader = response.headers.get('X-WP-TotalPages')
  const totalPages = Number(totalPagesHeader)
  if (!totalPagesHeader || !Number.isSafeInteger(totalPages) || totalPages < 0) {
    throw new Error(`WordPress API response for ${wpApiUrl} has an invalid X-WP-TotalPages header`)
  }

  return {data: await response.json(), totalPages}
}