import { Extension } from '@tiptap/core';
import { Plugin, TextSelection, type EditorState, type Transaction } from 'prosemirror-state';
import { Fragment } from '@tiptap/pm/model';
import { convertPlainTextToIndependentLines, parseAndNormalizePastedContent } from './independentLineExtension';

const IDENTIFIED_BLOCKS = [
  'paragraph',
  'heading',
  'listItem',
  'taskItem',
  'blockquote',
  'codeBlock',
  'horizontalRule',
  'image',
];

const makeBlockId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `block-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

export const StructuredBlockIdentity = Extension.create({
  name: 'structuredBlockIdentity',

  addGlobalAttributes() {
    return [{
      types: IDENTIFIED_BLOCKS,
      attributes: {
        blockId: {
          default: null,
          parseHTML: (element) => element.getAttribute('data-block-id'),
          renderHTML: (attributes) => attributes.blockId ? { 'data-block-id': attributes.blockId } : {},
        },
      },
    }];
  },

  addProseMirrorPlugins() {
    return [new Plugin({
      appendTransaction: (transactions, _oldState, state) => {
        if (!transactions.some((transaction) => transaction.docChanged)) return null;
        const seen = new Set<string>();
        let tr = state.tr;

        state.doc.descendants((node, position) => {
          if (!IDENTIFIED_BLOCKS.includes(node.type.name)) return;
          const resolved = state.doc.resolve(position);
          const parentType = resolved.parent.type.name;
          // A list item is the logical block. Its first paragraph is rich-text
          // content rather than a second independently movable block.
          if (node.type.name === 'paragraph' && (parentType === 'listItem' || parentType === 'taskItem')) return;

          const current = typeof node.attrs.blockId === 'string' ? node.attrs.blockId : '';
          if (current && !seen.has(current)) {
            seen.add(current);
            return;
          }
          const blockId = makeBlockId();
          seen.add(blockId);
          tr = tr.setNodeMarkup(position, undefined, { ...node.attrs, blockId });
        });

        return tr.docChanged ? tr : null;
      },
    })];
  },
});

/** Lift exactly the selected list-item subtree, leaving its following siblings
 * under the old parent. ProseMirror's generic liftListItem intentionally wraps
 * following siblings under the lifted item, which is not Muse's policy. */
export function liftListItemPreservingSiblings(
  state: EditorState,
  dispatch?: (transaction: Transaction) => void,
) {
  const { $from } = state.selection;
  let itemDepth = -1;
  for (let depth = $from.depth; depth > 0; depth--) {
    const name = $from.node(depth).type.name;
    if (name === 'listItem' || name === 'taskItem') {
      itemDepth = depth;
      break;
    }
  }
  if (itemDepth < 4) return false;
  const listDepth = itemDepth - 1;
  const parentItemDepth = itemDepth - 2;
  const grandListDepth = itemDepth - 3;
  const currentItem = $from.node(itemDepth);
  const containingList = $from.node(listDepth);
  const parentItem = $from.node(parentItemDepth);
  const grandList = $from.node(grandListDepth);
  if (!['bulletList', 'orderedList', 'taskList'].includes(containingList.type.name)) return false;
  if (!['listItem', 'taskItem'].includes(parentItem.type.name)) return false;
  if (!['bulletList', 'orderedList', 'taskList'].includes(grandList.type.name)) return false;
  if (currentItem.type !== parentItem.type) return false;

  const currentIndex = $from.index(listDepth);
  const nestedListIndex = $from.index(parentItemDepth);
  const parentItemIndex = $from.index(grandListDepth);
  const remainingNestedItems = [...Array(containingList.childCount).keys()]
    .filter((index) => index !== currentIndex)
    .map((index) => containingList.child(index));
  const parentChildren = [...Array(parentItem.childCount).keys()].flatMap((index) => {
    const child = parentItem.child(index);
    if (index !== nestedListIndex) return [child];
    return remainingNestedItems.length
      ? [containingList.copy(Fragment.fromArray(remainingNestedItems))]
      : [];
  });
  const updatedParent = parentItem.copy(Fragment.fromArray(parentChildren));
  const blockId = currentItem.attrs.blockId || makeBlockId();
  const movedItem = currentItem.type.create({ ...currentItem.attrs, blockId }, currentItem.content, currentItem.marks);
  const grandChildren = [...Array(grandList.childCount).keys()].flatMap((index) => {
    if (index !== parentItemIndex) return [grandList.child(index)];
    return [updatedParent, movedItem];
  });
  const updatedGrandList = grandList.copy(Fragment.fromArray(grandChildren));
  if (!grandList.type.validContent(updatedGrandList.content)) return false;
  if (!dispatch) return true;

  const replaceFrom = $from.before(grandListDepth);
  let transaction = state.tr.replaceWith(replaceFrom, replaceFrom + grandList.nodeSize, updatedGrandList);
  let caret = -1;
  transaction.doc.descendants((node, position) => {
    if (caret >= 0) return false;
    if (node.attrs?.blockId === blockId) {
      const paragraph = node.firstChild;
      caret = position + 2 + Math.min($from.parentOffset, paragraph?.content.size || 0);
      return false;
    }
  });
  if (caret >= 0) transaction = transaction.setSelection(TextSelection.create(transaction.doc, caret));
  dispatch(transaction.scrollIntoView());
  return true;
}

type LegacyKind = 'bullet' | 'ordered' | 'task' | 'plain';

interface ListFrame {
  kind: Exclude<LegacyKind, 'plain'>;
  list: HTMLElement;
  lastItem: HTMLLIElement | null;
}

function stripLegacyLineAttributes(element: HTMLElement) {
  for (const attribute of [
    'data-line-kind',
    'data-line-indent',
    'data-line-markerless',
    'data-line-number',
    'data-line-checked',
  ]) element.removeAttribute(attribute);
  element.style.removeProperty('--muse-line-indent');
  if (!element.getAttribute('style')) element.removeAttribute('style');
}

function createList(kind: Exclude<LegacyKind, 'plain'>) {
  const list = document.createElement(kind === 'ordered' ? 'ol' : 'ul');
  if (kind === 'task') list.setAttribute('data-type', 'taskList');
  return list;
}

function appendParagraphToItem(item: HTMLLIElement, paragraph: HTMLElement) {
  const taskBody = item.querySelector<HTMLElement>(':scope > div');
  (taskBody || item).append(paragraph);
}

function createListItem(kind: Exclude<LegacyKind, 'plain'>, source: HTMLParagraphElement) {
  const item = document.createElement('li');
  const paragraph = source.cloneNode(true) as HTMLParagraphElement;
  const oldBlockId = paragraph.getAttribute('data-block-id');
  stripLegacyLineAttributes(paragraph);
  paragraph.removeAttribute('data-block-id');
  if (oldBlockId) item.setAttribute('data-block-id', oldBlockId);

  if (kind !== 'task') {
    item.append(paragraph);
    return item;
  }

  const checked = source.getAttribute('data-line-checked') === 'true';
  item.setAttribute('data-type', 'taskItem');
  item.setAttribute('data-checked', checked ? 'true' : 'false');
  const label = document.createElement('label');
  label.setAttribute('contenteditable', 'false');
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = checked;
  const marker = document.createElement('span');
  label.append(checkbox, marker);
  const body = document.createElement('div');
  body.append(paragraph);
  item.append(label, body);
  return item;
}

/**
 * Converts Muse 1.1 independent-line paragraphs into real ProseMirror list
 * trees. Already-structured native lists pass through untouched so stable
 * block IDs survive autosave and reload.
 */
export function migrateIndependentLinesToStructuredContent(content: string) {
  if (!content) return content;
  const legacyRoot = document.createElement('div');
  legacyRoot.innerHTML = content;
  if (!legacyRoot.querySelector('p[data-line-kind]')) return legacyRoot.innerHTML;
  const output = document.createElement('div');
  let frames: ListFrame[] = [];

  const resetLists = () => { frames = []; };

  for (const child of [...legacyRoot.childNodes]) {
    if (!(child instanceof HTMLParagraphElement) || !child.hasAttribute('data-line-kind')) {
      resetLists();
      output.append(child.cloneNode(true));
      continue;
    }

    const kind = (child.getAttribute('data-line-kind') || 'plain') as LegacyKind;
    const requestedIndent = Math.max(0, Math.min(8, Number(child.getAttribute('data-line-indent')) || 0));

    if (kind === 'plain') {
      const paragraph = child.cloneNode(true) as HTMLParagraphElement;
      stripLegacyLineAttributes(paragraph);
      const parentFrame = requestedIndent > 0 ? frames[requestedIndent - 1] : null;
      if (parentFrame?.lastItem) {
        appendParagraphToItem(parentFrame.lastItem, paragraph);
        frames = frames.slice(0, requestedIndent);
      } else {
        resetLists();
        output.append(paragraph);
      }
      continue;
    }

    // A level can only be created beneath an existing previous list item.
    const indent = Math.min(requestedIndent, frames.length);
    frames = frames.slice(0, indent + 1);
    let frame = frames[indent];
    if (!frame || frame.kind !== kind) {
      const list = createList(kind);
      if (indent === 0) {
        output.append(list);
      } else {
        const parent = frames[indent - 1]?.lastItem;
        if (!parent) {
          resetLists();
          output.append(list);
        } else {
          parent.append(list);
        }
      }
      frame = { kind, list, lastItem: null };
      frames[indent] = frame;
      frames = frames.slice(0, indent + 1);
    }

    const item = createListItem(kind, child);
    frame.list.append(item);
    frame.lastItem = item;
  }

  return output.innerHTML;
}

export function normalizeStructuredEditorContent(content: string) {
  return migrateIndependentLinesToStructuredContent(content);
}

export function convertPlainTextToStructuredContent(text: string) {
  return migrateIndependentLinesToStructuredContent(convertPlainTextToIndependentLines(text));
}

export function parseStructuredPastedContent(rawHtml: string, plainText: string) {
  return migrateIndependentLinesToStructuredContent(parseAndNormalizePastedContent(rawHtml, plainText));
}
