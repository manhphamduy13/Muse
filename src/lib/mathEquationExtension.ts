import { Node, mergeAttributes } from '@tiptap/core';

const loadKatex = () => import('katex').then((module) => module.default);

function latexFromElement(element: HTMLElement) {
  return element.getAttribute('data-latex')
    || element.querySelector('[data-latex-source], code')?.textContent
    || element.textContent
    || '';
}

async function renderEquation(target: HTMLElement, latex: string) {
  const renderId = crypto.randomUUID();
  target.dataset.renderId = renderId;
  target.replaceChildren();
  if (!latex.trim()) return;
  try {
    const katex = await loadKatex();
    if (!target.isConnected || target.dataset.renderId !== renderId) return;
    katex.render(latex, target, {
      displayMode: true,
      throwOnError: true,
      strict: false,
      trust: false,
    });
    target.removeAttribute('data-error');
  } catch (error) {
    target.dataset.error = 'true';
    target.textContent = error instanceof Error ? error.message : 'Invalid LaTeX formula';
  }
}

export const MathEquation = Node.create({
  name: 'mathEquation',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (element) => latexFromElement(element as HTMLElement),
        renderHTML: (attributes) => ({ 'data-latex': attributes.latex }),
      },
    };
  },

  parseHTML() {
    return [
      { tag: 'div[data-type="math-equation"]' },
      { tag: 'div.notion-math' },
    ];
  },

  renderHTML({ HTMLAttributes, node }) {
    return ['div', mergeAttributes(HTMLAttributes, {
      'data-type': 'math-equation',
      class: 'muse-math-equation',
    }), ['span', { 'data-latex-source': 'true' }, node.attrs.latex]];
  },

  addNodeView() {
    return ({ node, getPos, view }) => {
      const dom = document.createElement('div');
      dom.className = 'muse-math-equation';
      dom.dataset.type = 'math-equation';
      dom.contentEditable = 'false';
      dom.title = 'Click to edit LaTeX';

      const output = document.createElement('div');
      output.className = 'muse-math-output';

      const editorPane = document.createElement('div');
      editorPane.className = 'muse-math-inline-editor';
      const sigma = document.createElement('span');
      sigma.className = 'muse-math-inline-sigma';
      sigma.textContent = 'Σ';
      const inputWrap = document.createElement('label');
      inputWrap.className = 'muse-math-inline-field';
      const label = document.createElement('span');
      label.textContent = 'LaTeX equation';
      const input = document.createElement('input');
      input.type = 'text';
      input.spellcheck = false;
      input.autocomplete = 'off';
      input.placeholder = String.raw`Type LaTeX, e.g. \frac{a}{b}`;
      input.setAttribute('aria-label', 'LaTeX equation');
      const hint = document.createElement('small');
      hint.textContent = 'Press Enter to render · Esc to cancel';
      inputWrap.append(label, input, hint);
      editorPane.append(sigma, inputWrap);
      dom.append(output, editorPane);

      let editing = false;

      const finishEditing = () => {
        editing = false;
        dom.classList.remove('is-editing');
      };

      const startEditing = () => {
        if (editing) return;
        editing = true;
        input.value = String(node.attrs.latex || '');
        dom.classList.add('is-editing');
        requestAnimationFrame(() => {
          input.focus({ preventScroll: true });
          input.select();
          dom.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      };

      const commit = () => {
        const latex = input.value.trim();
        if (!latex) {
          input.focus();
          editorPane.classList.remove('invalid');
          void editorPane.offsetWidth;
          editorPane.classList.add('invalid');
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
      if (initialLatex) void renderEquation(output, initialLatex);
      else requestAnimationFrame(startEditing);

      return {
        dom,
        stopEvent: (event) => editorPane.contains(event.target as globalThis.Node),
        update(updatedNode) {
          if (updatedNode.type.name !== 'mathEquation') return false;
          node = updatedNode;
          const latex = String(node.attrs.latex || '');
          input.value = latex;
          void renderEquation(output, latex);
          return true;
        },
      };
    };
  },
});
