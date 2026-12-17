# Muse structured editor architecture

## Engine and source of truth

Muse uses Tiptap 3 on top of ProseMirror. The ProseMirror document is the
editing source of truth; rendered DOM and list markers are views of that
document and are not used to infer hierarchy.

Documents are currently serialized as schema-aware HTML for compatibility
with existing Muse workspaces. Every logical movable block receives a stable
`data-block-id`. A future JSON persistence migration can use the same node
schema without changing keyboard behavior.

## Current structural schema

- `doc -> block+`
- text blocks: paragraph, heading 1-3, blockquote, code block
- lists: bulletList, orderedList, taskList
- list entries: listItem and taskItem
- list item content: paragraph followed by zero or more block children
- atomic blocks: horizontal rule and editor image

Muse 1.1 legacy paragraphs containing `data-line-kind` and
`data-line-indent` are migrated to native nested lists when loaded. Native
lists are never flattened during autosave, so block IDs and hierarchy remain
stable across save/reload.

## Keyboard decision table

| Context | Key | Transaction |
| --- | --- | --- |
| IME composition | any structural key | Let the browser/IME handle it |
| text selection | Backspace/Delete | Schema-aware range deletion |
| text caret, not at boundary | Backspace/Delete | Native grapheme deletion |
| nested list item start | Backspace | Lift only the current subtree; preserve following siblings under the old parent |
| root list item start | Backspace | Native list-item lift/removal of list formatting |
| list item | Tab | Nest current subtree under the previous compatible sibling |
| nested list item | Shift+Tab | Lift only the current subtree by one level |
| parent label end with children | Enter | Insert an empty sibling after the complete parent subtree |
| ordinary non-empty list item | Enter | Native splitListItem behavior |
| empty list item | Enter | Native list exit/lift behavior |
| any text block | Shift+Enter | Insert a hard break; never run structural Enter logic |
| parent label end with children | Delete | Refuse ambiguous forward merge instead of reparenting descendants |
| compatible leaf boundary | Delete | Native join-forward behavior |

Structural operations are single ProseMirror transactions, so history restores
content, hierarchy, IDs, and selection together.

## Subtree policy

Muse intentionally differs from ProseMirror's stock `liftListItem` in one
case. Given `A -> [B -> B1, C]`, lifting B produces root siblings
`A, B, D`; B keeps B1 and C remains under A. The stock command moves C under
B, so Muse uses `liftListItemPreservingSiblings` instead.

Block menu Duplicate/Delete/Copy/Insert and drag start resolve the nearest
listItem/taskItem as the semantic block. This prevents manipulating only the
paragraph label or accidentally moving the entire surrounding list.

## Clipboard

Notion, Word, Google Docs, native HTML lists, legacy Muse lines, and plain-text
markers pass through one normalization path. Rich inline marks are retained,
then legacy line metadata is converted into native list nodes. Number labels
are derived by ordered-list structure and are never stored in text.

## Automated verification

Run:

```powershell
npm.cmd run lint
node scripts/editor-structure-regression.mjs 9444
npm.cmd run build
```

The browser regression covers migration, nested import, rich marks, stable
block IDs after reload, nesting, subtree-preserving lift, Undo/Redo, Enter
after a parent subtree, and Backspace at a nested item boundary.

## Remaining advanced phases

The following master-prompt items require dedicated schema extensions and are
not marked complete yet: toggle/toggle-heading nodes, true callout containers,
columns, table cell selection and merge/unmerge, equations, video/audio/file
blocks, multi-block node selection, academic outline numbering controls, and
inside-container drag targets. They must reuse the transaction and stable-ID
rules above rather than being implemented as decorative HTML.
