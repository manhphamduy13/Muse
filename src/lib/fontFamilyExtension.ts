import { Mark, mergeAttributes } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    fontFamily: {
      setFontFamily: (family: string) => ReturnType;
      unsetFontFamily: () => ReturnType;
    };
  }
}

export const FontFamily = Mark.create({
  name: 'fontFamily',

  addAttributes() {
    return {
      family: {
        default: null,
        parseHTML: (element) => element.style.fontFamily || null,
        renderHTML: (attributes) => attributes.family ? { style: `font-family: ${attributes.family}` } : {},
      },
    };
  },

  parseHTML() {
    return [{ style: 'font-family' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setFontFamily: (family: string) => ({ chain }) => chain().setMark(this.name, { family }).run(),
      unsetFontFamily: () => ({ chain }) => chain().unsetMark(this.name).run(),
    };
  },
});
