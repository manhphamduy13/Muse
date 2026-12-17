import { Mark, mergeAttributes } from '@tiptap/core';

/** Inline superscript formatting used by Muse's caret typing shortcut. */
export const InlineSuperscript = Mark.create({
  name: 'inlineSuperscript',
  excludes: 'code',

  parseHTML() {
    return [{ tag: 'sup' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['sup', mergeAttributes(HTMLAttributes, { 'data-muse-superscript': 'true' }), 0];
  },
});
