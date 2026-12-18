import { LinkIcon } from '@sanity/icons/Link'
import { defineField, defineType } from 'sanity'
import { getSanitySlugCandidates } from '../../lib/sanity-slug'

export const redirectType = defineType({
  name: 'redirect',
  title: 'Redirect',
  type: 'document',
  icon: LinkIcon,
  fields: [
    defineField({
      name: 'source',
      type: 'string',
      description: 'Previous post slug, without a leading slash.',
      validation: (rule) =>
        rule.required().custom(async (value, context) => {
          if (!value) return true
          if (value.includes('/') || value === '.' || value === '..') {
            return 'Enter a single-path slug without slashes.'
          }

          const client = context.getClient({ apiVersion: '2025-08-15' })
          const existingId = await client.fetch<string | null>(
            '*[_type == "redirect" && isActive != false && source in $sources && _id != $id][0]._id',
            {
              sources: getSanitySlugCandidates(value),
              id: context.document?._id ?? '',
            },
          )
          return existingId
            ? 'An active redirect already uses this source slug.'
            : true
        }),
    }),
    defineField({
      name: 'destination',
      type: 'string',
      description: 'Current post slug, without a leading slash.',
      validation: (rule) =>
        rule.required().custom((value, context) => {
          if (!value || value.includes('/') || value === '.' || value === '..') {
            return 'Enter a single-path slug without slashes.'
          }
          return value === context.document?.source
            ? 'Source and destination must be different.'
            : true
        }),
    }),
    defineField({
      name: 'status',
      type: 'number',
      initialValue: 308,
      options: {
        list: [
          { title: '301 - Moved Permanently', value: 301 },
          { title: '308 - Permanent Redirect', value: 308 },
        ],
        layout: 'radio',
      },
      validation: (rule) => rule.required().custom((value) =>
        value === 301 || value === 308 ? true : 'Choose status 301 or 308',
      ),
    }),
    defineField({
      name: 'post',
      type: 'reference',
      to: [{ type: 'post' }],
    }),
    defineField({
      name: 'createdAt',
      type: 'datetime',
      initialValue: () => new Date().toISOString(),
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'isActive',
      type: 'boolean',
      initialValue: true,
    }),
  ],
  preview: {
    select: {
      title: 'source',
      subtitle: 'destination',
    },
  },
})
