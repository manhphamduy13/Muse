import { Node, mergeAttributes } from '@tiptap/core';
import { NodeSelection } from 'prosemirror-state';
import { insertPoint } from 'prosemirror-transform';

export const EditorImage = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: '' },
      title: { default: null },
      width: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-width') || element.style.width || null,
        renderHTML: (attributes) => attributes.width ? { 'data-width': attributes.width, style: `width: ${attributes.width}` } : {},
      },
      caption: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-caption') || '',
        renderHTML: (attributes) => attributes.caption ? { 'data-caption': attributes.caption } : {},
      },
      cropped: {
        default: false,
        parseHTML: (element) => element.getAttribute('data-cropped') === 'true',
        renderHTML: (attributes) => attributes.cropped ? { 'data-cropped': 'true' } : {},
      },
      cropX: {
        default: 50,
        parseHTML: (element) => Number(element.getAttribute('data-crop-x') || 50),
        renderHTML: (attributes) => ({ 'data-crop-x': attributes.cropX }),
      },
      cropY: {
        default: 50,
        parseHTML: (element) => Number(element.getAttribute('data-crop-y') || 50),
        renderHTML: (attributes) => ({ 'data-crop-y': attributes.cropY }),
      },
      cropZoom: {
        default: 1,
        parseHTML: (element) => Number(element.getAttribute('data-crop-zoom') || 1),
        renderHTML: (attributes) => ({ 'data-crop-zoom': attributes.cropZoom }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'img[src]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes, { class: 'muse-editor-image' })];
  },

  addNodeView() {
    return ({ node, editor, getPos }) => {
      const frame = document.createElement('figure');
      frame.className = 'muse-image-frame';
      frame.contentEditable = 'false';
      frame.title = 'Drag the image to move it between lines';

      const viewport = document.createElement('div');
      viewport.className = 'muse-image-viewport';
      frame.append(viewport);

      const image = document.createElement('img');
      image.className = 'muse-editor-image';
      image.draggable = false;
      viewport.append(image);

      const toolbar = document.createElement('div');
      toolbar.className = 'muse-image-hover-toolbar';
      const menuButton = document.createElement('button');
      menuButton.type = 'button';
      menuButton.className = 'muse-image-menu-button';
      menuButton.textContent = '•••';
      menuButton.setAttribute('aria-label', 'Image options');
      toolbar.append(menuButton);
      frame.append(toolbar);

      const actionMenu = document.createElement('div');
      actionMenu.className = 'muse-image-action-menu';
      const cropButton = document.createElement('button');
      cropButton.type = 'button';
      cropButton.textContent = 'Crop';
      const captionButton = document.createElement('button');
      captionButton.type = 'button';
      captionButton.textContent = 'Add caption';
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'danger';
      deleteButton.textContent = 'Delete image';
      actionMenu.append(cropButton, captionButton, deleteButton);
      frame.append(actionMenu);

      const cropPanel = document.createElement('div');
      cropPanel.className = 'muse-image-crop-panel';
      const cropControl = (label: string, min: string, max: string, step: string) => {
        const wrapper = document.createElement('label');
        wrapper.textContent = label;
        const input = document.createElement('input');
        input.type = 'range'; input.min = min; input.max = max; input.step = step;
        wrapper.append(input);
        cropPanel.append(wrapper);
        return input;
      };
      const zoomInput = cropControl('Zoom', '1', '2.5', '0.05');
      const xInput = cropControl('Horizontal', '0', '100', '1');
      const yInput = cropControl('Vertical', '0', '100', '1');
      const cropDone = document.createElement('button');
      cropDone.type = 'button'; cropDone.textContent = 'Done';
      cropPanel.append(cropDone);
      frame.append(cropPanel);

      const caption = document.createElement('figcaption');
      const captionInput = document.createElement('input');
      captionInput.type = 'text';
      captionInput.maxLength = 240;
      captionInput.placeholder = 'Write a caption…';
      captionInput.setAttribute('aria-label', 'Image caption');
      const captionRemove = document.createElement('button');
      captionRemove.type = 'button';
      captionRemove.className = 'muse-caption-remove';
      captionRemove.textContent = 'Remove';
      captionRemove.setAttribute('aria-label', 'Remove image caption');
      caption.append(captionInput, captionRemove);
      frame.append(caption);

      const handles = ['nw', 'ne', 'sw', 'se'].map((corner) => {
        const handle = document.createElement('button');
        handle.type = 'button';
        handle.className = `muse-image-resize-handle ${corner}`;
        handle.dataset.corner = corner;
        handle.setAttribute('aria-label', `Resize image from ${corner} corner`);
        frame.append(handle);
        return handle;
      });

      let cropOpen = false;
      let captionOpen = Boolean(node.attrs.caption);
      let menuOpen = false;
      const updateAttrs = (attributes: Record<string, unknown>) => {
        const position = typeof getPos === 'function' ? getPos() : undefined;
        if (typeof position !== 'number') return;
        const current = editor.state.doc.nodeAt(position);
        if (!current) return;
        editor.view.dispatch(editor.state.tr.setNodeMarkup(position, undefined, { ...current.attrs, ...attributes }));
      };

      const applyNode = (nextNode: typeof node) => {
        image.src = nextNode.attrs.src || '';
        image.alt = nextNode.attrs.alt || '';
        image.title = nextNode.attrs.title || '';
        frame.style.width = nextNode.attrs.width || 'min(100%, 680px)';
        frame.classList.toggle('crop-enabled', Boolean(nextNode.attrs.cropped));
        frame.classList.toggle('crop-open', cropOpen);
        frame.classList.toggle('menu-open', menuOpen);
        frame.classList.toggle('caption-open', captionOpen || Boolean(nextNode.attrs.caption));
        image.style.transformOrigin = `${nextNode.attrs.cropX}% ${nextNode.attrs.cropY}%`;
        image.style.transform = nextNode.attrs.cropped ? `scale(${nextNode.attrs.cropZoom})` : '';
        zoomInput.value = String(nextNode.attrs.cropZoom ?? 1);
        xInput.value = String(nextNode.attrs.cropX ?? 50);
        yInput.value = String(nextNode.attrs.cropY ?? 50);
        if (document.activeElement !== captionInput) captionInput.value = nextNode.attrs.caption || '';
      };
      applyNode(node);

      menuButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        menuOpen = !menuOpen;
        frame.classList.toggle('menu-open', menuOpen);
      });
      frame.addEventListener('mouseleave', () => {
        if (cropOpen) return;
        menuOpen = false;
        frame.classList.remove('menu-open');
      });

      cropButton.addEventListener('click', (event) => {
        event.stopPropagation();
        menuOpen = false;
        cropOpen = !cropOpen;
        if (cropOpen && !node.attrs.cropped) updateAttrs({ cropped: true });
        applyNode(node);
      });
      cropDone.addEventListener('click', (event) => { event.stopPropagation(); cropOpen = false; applyNode(node); });
      captionButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        menuOpen = false;
        captionOpen = true;
        frame.classList.add('caption-open');
        applyNode(node);
        requestAnimationFrame(() => captionInput.focus());
      });
      captionRemove.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        captionInput.value = '';
        captionOpen = false;
        frame.classList.remove('caption-open');
        updateAttrs({ caption: '' });
      });
      deleteButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const position = typeof getPos === 'function' ? getPos() : undefined;
        if (typeof position !== 'number') return;
        const current = editor.state.doc.nodeAt(position);
        if (!current) return;
        editor.view.dispatch(editor.state.tr.delete(position, position + current.nodeSize).scrollIntoView());
        editor.view.focus();
      });
      const updateCrop = () => updateAttrs({
        cropped: true,
        cropZoom: Number(zoomInput.value),
        cropX: Number(xInput.value),
        cropY: Number(yInput.value),
      });
      [zoomInput, xInput, yInput].forEach((input) => input.addEventListener('input', updateCrop));
      captionInput.addEventListener('input', () => updateAttrs({ caption: captionInput.value }));

      const startResize = (event: PointerEvent) => {
        event.preventDefault(); event.stopPropagation();
        const startX = event.clientX;
        const startWidth = frame.getBoundingClientRect().width;
        const corner = (event.currentTarget as HTMLElement).dataset.corner || 'se';
        const direction = corner.endsWith('w') ? -1 : 1;
        const editorWidth = editor.view.dom.getBoundingClientRect().width;
        let nextWidth = startWidth;
        const move = (moveEvent: PointerEvent) => {
          nextWidth = Math.max(120, Math.min(editorWidth, startWidth + (moveEvent.clientX - startX) * direction));
          frame.style.width = `${Math.round(nextWidth)}px`;
        };
        const finish = () => {
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', finish);
          updateAttrs({ width: `${Math.round(nextWidth)}px` });
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', finish, { once: true });
      };
      handles.forEach((handle) => handle.addEventListener('pointerdown', startResize));

      const startDrag = (event: PointerEvent) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest('button,input,label')) return;
        const startX = event.clientX; const startY = event.clientY;
        let dragging = false;
        const indicator = document.createElement('div');
        indicator.className = 'muse-image-drop-indicator';
        const move = (moveEvent: PointerEvent) => {
          if (!dragging && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 6) return;
          dragging = true;
          moveEvent.preventDefault();
          frame.classList.add('is-dragging');
          document.documentElement.classList.add('muse-image-dragging');
          if (!indicator.isConnected) document.body.append(indicator);
          const hit = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY) as HTMLElement | null;
          const block = hit?.closest<HTMLElement>('.ProseMirror p,.ProseMirror h1,.ProseMirror h2,.ProseMirror h3,.ProseMirror li,.ProseMirror figure');
          if (block && block !== frame) {
            const rect = block.getBoundingClientRect();
            const top = moveEvent.clientY < rect.top + rect.height / 2 ? rect.top : rect.bottom;
            indicator.style.cssText = `display:block;position:fixed;left:${rect.left}px;top:${top}px;width:${rect.width}px`;
          } else indicator.style.display = 'none';
        };
        const finish = (upEvent: PointerEvent) => {
          window.removeEventListener('pointermove', move);
          frame.classList.remove('is-dragging');
          document.documentElement.classList.remove('muse-image-dragging');
          indicator.remove();
          if (!dragging) {
            const position = typeof getPos === 'function' ? getPos() : undefined;
            if (typeof position === 'number') editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, position)));
            return;
          }
          upEvent.preventDefault();
          const source = typeof getPos === 'function' ? getPos() : undefined;
          const coordinates = editor.view.posAtCoords({ left: upEvent.clientX, top: upEvent.clientY });
          if (typeof source !== 'number' || !coordinates) return;
          const movingNode = editor.state.doc.nodeAt(source);
          if (!movingNode || (coordinates.pos >= source && coordinates.pos <= source + movingNode.nodeSize)) return;
          let transaction = editor.state.tr.delete(source, source + movingNode.nodeSize);
          const mappedTarget = transaction.mapping.map(coordinates.pos, -1);
          const insertion = insertPoint(transaction.doc, mappedTarget, movingNode.type);
          if (insertion === null) return;
          transaction = transaction.insert(insertion, movingNode);
          transaction = transaction.setSelection(NodeSelection.create(transaction.doc, insertion));
          editor.view.dispatch(transaction.scrollIntoView());
          editor.view.focus();
        };
        window.addEventListener('pointermove', move, { passive: false });
        window.addEventListener('pointerup', finish, { once: true });
      };
      frame.addEventListener('pointerdown', startDrag);

      return {
        dom: frame,
        update: (nextNode) => {
          if (nextNode.type.name !== 'image') return false;
          node = nextNode; applyNode(nextNode); return true;
        },
        selectNode: () => frame.classList.add('is-selected'),
        deselectNode: () => frame.classList.remove('is-selected'),
        stopEvent: (event) => Boolean((event.target as HTMLElement)?.closest('button,input,label')),
        destroy: () => {
          frame.removeEventListener('pointerdown', startDrag);
          handles.forEach((handle) => handle.removeEventListener('pointerdown', startResize));
        },
      };
    };
  },
});
