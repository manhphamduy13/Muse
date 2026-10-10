/**
 * Svelte 5 click outside action
 * Dismisses popovers, dropdowns, and flyout menus when the user clicks outside.
 */
export function clickOutside(node: HTMLElement, onOutside: () => void) {
  // Actions can mount during the same delegated pointer/click cycle that opens
  // a menu. Arm on the next task so that opening gesture cannot close it again.
  let armed = false;
  const armTimer = window.setTimeout(() => (armed = true), 0);

  function handlePointerDown(event: PointerEvent | MouseEvent) {
    if (!armed) return;
    const target = event.target as Node | null;
    if (!target) return;

    // If click is outside the node and not inside any portal / toast
    if (!event.composedPath().includes(node) && !node.contains(target)) {
      onOutside();
    }
  }

  // Use capture phase to catch pointer events before stopPropagation can interfere
  document.addEventListener('pointerdown', handlePointerDown, true);

  return {
    destroy() {
      window.clearTimeout(armTimer);
      document.removeEventListener('pointerdown', handlePointerDown, true);
    },
  };
}
