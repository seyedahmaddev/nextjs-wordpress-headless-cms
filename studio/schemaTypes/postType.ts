import { ComposeIcon } from '@sanity/icons/Compose';
import { defineField, defineType } from 'sanity';
import {
  getSanityDocumentIdCandidates,
  getSanitySlugCandidates,
} from '../../lib/sanity-slug';

export const postType = defineType({
  name: 'post',
  title: 'Post',
  type: 'document',
  icon: ComposeIcon,
  fields: [
    defineField({ name: 'title', type: 'string' }),
    defineField({
      name: 'slug',
      type: 'slug',
      options: {
        source: 'title',
        maxLength: 96,
        slugify: (input: string) =>
          input
            .normalize('NFC')
            .trim()
            .toLowerCase()
            .replace(/\s+/g, '-')
            .replace(/[^\p{L}\p{N}-]/gu, '')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, ''),
      },
      validation: (rule) =>
        rule.required().custom(async (value, context) => {
          if (!value?.current) return true;

          const documentId = context.document?._id;
          const postId = documentId?.replace(/^drafts\./, '') ?? '';
          const postIds = getSanityDocumentIdCandidates(documentId);
          const client = context.getClient({ apiVersion: '2025-08-15' });
          const sources = getSanitySlugCandidates(value.current);
          const [duplicateCount, conflictingRedirect] = await Promise.all([
            client.fetch<number>(
              'count(*[_type == "post" && slug.current in $sources && !(_id in $postIds)])',
              { sources, postIds },
            ),
            client.fetch<string | null>(
              '*[_type == "redirect" && isActive != false && source in $sources && (!defined(post._ref) || post._ref != $postId)][0]._id',
              { sources, postId },
            ),
          ]);

          if (duplicateCount > 0) return 'Another post already uses this slug.';
          if (conflictingRedirect) return 'This slug is reserved by an active redirect.';
          return true;
        }),
    }),
    defineField({ name: 'date', type: 'datetime' }),
    defineField({ name: 'modified', type: 'datetime' }),
    defineField({
      name: 'status',
      type: 'string',
      options: {
        list: [
          { title: 'Published', value: 'publish' },
          { title: 'Future', value: 'future' },
          { title: 'Draft', value: 'draft' },
          { title: 'Pending', value: 'pending' },
          { title: 'Private', value: 'private' },
          { title: 'Trash', value: 'trash' },
          { title: 'Auto-Draft', value: 'auto-draft' },
          { title: 'Inherit', value: 'inherit' },
        ],
      },
    }),
    defineField({
      name: 'content',
      type: 'portableText',
    }),
    defineField({
      name: 'excerpt',
      type: 'portableText',
    }),
    defineField({
      name: 'featuredMedia',
      type: 'image',
      fields: [
        defineField({
          name: 'promptForImage',
          title: 'Image prompt',
          type: 'text',
          rows: 2,
        }),
      ],
      options: {
        aiAssist: {
          imageInstructionField: 'promptForImage',
        },
      },
    }),
    defineField({ name: 'sticky', type: 'boolean' }),
    defineField({
      name: 'author',
      type: 'reference',
      to: [{ type: 'author' }],
    }),
    defineField({
      name: 'categories',
      type: 'array',
      of: [{ type: 'reference', to: [{ type: 'category' }] }],
    }),
    defineField({
      name: 'tags',
      type: 'array',
      of: [{ type: 'reference', to: [{ type: 'tag' }] }],
    }),
  ],
  preview: {
    select: {
      title: 'title',
      subtitle: 'author.name',
      media: 'featuredMedia',
    },
  },
});