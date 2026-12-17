import { Node, mergeAttributes } from '@tiptap/core';
import { Selection } from 'prosemirror-state';

const loadKatex = () => import('katex').then((module) => module.default);

async function renderInlineEquation(target: HTMLElement, latex: string) {
  const renderId = crypto.randomUUID();
  target.dataset.renderId = renderId;
  target.replaceChildren();
  if (!latex.trim()) return;
  try {
    const katex = await loadKatex();
    if (!target.isConnected || target.dataset.renderId !== renderId) return;
    katex.render(latex, target, { displayMode: false, throwOnError: true, strict: false, trust: false });
    target.removeAttribute('data-error');
  } catch (error) {
    target.dataset.error = 'true';
    target.textContent = error instanceof Error ? error.message : 'Invalid LaTeX';
  }
}

export const InlineMathEquation = Node.create({
  name: 'inlineMathEquation',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-latex') || element.textContent || '',
        renderHTML: (attributes) => ({ 'data-latex': attributes.latex }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="inline-math-equation"]' }];
  },

  renderHTML({ HTMLAttributes, node }) {
    return ['span', mergeAttributes(HTMLAttributes, {
      'data-type': 'inline-math-equation',
      class: 'muse-inline-math-equation',
    }), node.attrs.latex];
  },

  addNodeView() {
    return ({ node, getPos, view }) => {
      const dom = document.createElement('span');
      dom.className = 'muse-inline-math-equation';
      dom.dataset.type = 'inline-math-equation';
      dom.contentEditable = 'false';
      dom.title = 'Click to edit inline LaTeX';

      const output = document.createElement('span');
      output.className = 'muse-inline-math-output';
      const editorPane = document.createElement('span');
      editorPane.className = 'muse-inline-math-editor';
      const sigma = document.createElement('span');
      sigma.className = 'muse-inline-math-sigma';
      sigma.textContent = 'Σ';
      const input = document.createElement('input');
      input.type = 'text';
      input.spellcheck = false;
      input.autocomplete = 'off';
      input.placeholder = String.raw`LaTeX: x^2`;
      input.setAttribute('aria-label', 'Inline LaTeX equation');
      editorPane.append(sigma, input);
      dom.append(output, editorPane);

      let editing = false;

      const moveCaretAfter = () => {
        const pos = typeof getPos === 'function' ? getPos() : undefined;
        if (typeof pos !== 'number') return;
        const target = Math.min(pos + node.nodeSize, view.state.doc.content.size);
        view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(target), 1)));
        view.focus();
      };

      const finishEditing = (restoreCaret = true) => {
        editing = false;
        dom.classList.remove('is-editing');
        if (restoreCaret) requestAnimationFrame(moveCaretAfter);
      };

      const startEditing = () => {
        if (editing) return;
        editing = true;
        input.value = String(node.attrs.latex || '');
        dom.classList.add('is-editing');
        requestAnimationFrame(() => {
          input.focus({ preventScroll: true });
          input.select();
        });
      };

      const commit = () => {
        const latex = input.value.trim();
        if (!latex) {
          input.focus();
          dom.classList.remove('invalid');
          void dom.offsetWidth;
          dom.classList.add('invalid');
          return;
        }
        const pos = typeof getPos === 'function' ? getPos() : undefined;
        if (typeof pos !== 'number') return;
        view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, latex }));
        finishEditing();
      };

      input.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          commit();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          if (String(node.attrs.latex || '').trim()) finishEditing();
        }
      });
      input.addEventListener('pointerdown', (event) => event.stopPropagation());
      dom.addEventListener('click', (event) => {
        if (editorPane.contains(event.target as globalThis.Node)) return;
        event.preventDefault();
        event.stopPropagation();
        startEditing();
      });

      const initialLatex = String(node.attrs.latex || '');
      if (initialLatex) void renderInlineEquation(output, initialLatex);
      else requestAnimationFrame(startEditing);

      return {
        dom,
        stopEvent: (event) => editorPane.contains(event.target as globalThis.Node),
        ignoreMutation: () => true,
        update(updatedNode) {
          if (updatedNode.type.name !== 'inlineMathEquation') return false;
          node = updatedNode;
          const latex = String(node.attrs.latex || '');
          input.value = latex;
          void renderInlineEquation(output, latex);
          return true;
        },
      };
    };
  },
});
