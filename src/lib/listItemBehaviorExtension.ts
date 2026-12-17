import { Extension } from '@tiptap/core';

export const ListItemBehavior = Extension.create({
  name: 'listItemBehavior',

  addGlobalAttributes() {
    return [{
      types: ['listItem', 'taskItem'],
      attributes: {
        markerless: {
          default: false,
          parseHTML: (element) => element.getAttribute('data-markerless') === 'true',
          renderHTML: (attributes) => attributes.markerless ? { 'data-markerless': 'true' } : {},
        },
      },
    }];
  },
});
