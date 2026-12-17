import { Mark, mergeAttributes } from '@tiptap/core';

/** Inline subscript formatting used by Muse's underscore typing shortcut. */
export const InlineSubscript = Mark.create({
  name: 'inlineSubscript',
  excludes: 'code',

  parseHTML() {
    return [{ tag: 'sub' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['sub', mergeAttributes(HTMLAttributes, { 'data-muse-subscript': 'true' }), 0];
  },
});
