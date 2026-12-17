<script lang="ts">
  import { onMount } from 'svelte';

  let scroller = $state<HTMLElement | null>(null);
  let visible = $state(false);
  let hovering = $state(false);
  let dragging = $state(false);
  let top = $state(0);
  let right = $state(0);
  let height = $state(48);
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let pointerFrame = 0;
  let lastPointerScan = 0;
  let pendingPointer: { x: number; y: number } | null = null;

  function isScrollable(element: HTMLElement) {
    const style = getComputedStyle(element);
    return element.scrollHeight > element.clientHeight + 2 && /(auto|scroll|overlay)/.test(style.overflowY);
  }

  function findScroller(x: number, y: number) {
    for (const hit of document.elementsFromPoint(x, y)) {
      let node: HTMLElement | null = hit as HTMLElement;
      while (node && node !== document.body) {
        if (isScrollable(node)) return node;
        node = node.parentElement;
      }
    }
    return null;
  }

  function update(target = scroller) {
    if (!target || !target.isConnected || !isScrollable(target)) { visible = false; return; }
    scroller = target;
    const rect = target.getBoundingClientRect();
    const ratio = target.clientHeight / target.scrollHeight;
    height = Math.max(44, rect.height * ratio);
    const travel = Math.max(0, rect.height - height - 8);
    const progress = target.scrollTop / Math.max(1, target.scrollHeight - target.clientHeight);
    top = rect.top + 4 + travel * progress;
    right = Math.max(2, window.innerWidth - rect.right + 3);
  }

  function reveal(target: HTMLElement, linger = 900) {
    update(target); visible = true;
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (!hovering && !dragging) visible = false; }, linger);
  }

  onMount(() => {
    const move = (event: PointerEvent) => {
      if (dragging) return;
      pendingPointer = { x: event.clientX, y: event.clientY };
      if (pointerFrame) return;
      pointerFrame = requestAnimationFrame(() => {
        pointerFrame = 0;
        const point = pendingPointer;
        pendingPointer = null;
        if (!point) return;
        const now = performance.now();
        let target: HTMLElement | null = null;
        if (scroller?.isConnected) {
          const currentRect = scroller.getBoundingClientRect();
          if (point.y >= currentRect.top && point.y <= currentRect.bottom && Math.abs(currentRect.right - point.x) <= 32) target = scroller;
        }
        if (!target) {
          if (now - lastPointerScan < 72) return;
          lastPointerScan = now;
          target = findScroller(point.x, point.y);
        }
        if (!target) { if (!hovering) visible = false; return; }
        const rect = target.getBoundingClientRect();
        if (rect.right - point.x <= 28 && point.x <= rect.right + 4) reveal(target, 650);
        else if (!hovering) visible = false;
      });
    };
    const scroll = (event: Event) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && isScrollable(target)) reveal(target, 850);
    };
    const resize = () => update();
    window.addEventListener('pointermove', move, true);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', resize);
      if (pointerFrame) cancelAnimationFrame(pointerFrame);
      if (hideTimer) clearTimeout(hideTimer);
    };
  });

  function startDrag(event: PointerEvent) {
    if (!scroller) return;
    event.preventDefault();
    dragging = true; visible = true;
    const startY = event.clientY;
    const startScroll = scroller.scrollTop;
    const rect = scroller.getBoundingClientRect();
    const travel = Math.max(1, rect.height - height - 8);
    const scrollRange = scroller.scrollHeight - scroller.clientHeight;
    const move = (next: PointerEvent) => {
      if (!scroller) return;
      scroller.scrollTop = startScroll + (next.clientY - startY) * (scrollRange / travel);
      update();
    };
    const end = () => {
      dragging = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      if (!hovering) reveal(scroller!, 700);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end, { once: true });
  }
</script>

{#if visible}
  <button
    class="mac-overlay-scroll-thumb"
    class:hovering
    class:dragging
    style="top:{top}px;right:{right}px;height:{height}px"
    aria-label="Scroll content"
    title="Drag to scroll"
    onpointerenter={() => (hovering = true)}
    onpointerleave={() => { hovering = false; if (!dragging && scroller) reveal(scroller, 500); }}
    onpointerdown={startDrag}
  ></button>
{/if}
