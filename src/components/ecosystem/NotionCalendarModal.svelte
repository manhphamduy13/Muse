<script lang="ts">
  import type { Page } from '../../types';
  import Icon from '../Icon.svelte';

  let {
    isOpen = false,
    onClose,
    pages = [],
    onSelectPage,
    onUpdateRecordDate,
    startOfWeek = 'monday',
  } = $props<{
    isOpen: boolean;
    onClose: () => void;
    pages: Page[];
    onSelectPage: (id: string) => void;
    onUpdateRecordDate: (pageId: string, recordId: string, date: string) => void;
    startOfWeek?: 'monday' | 'sunday';
  }>();

  let monthCursor = $state(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  let draggedTask = $state<{ pageId: string; recordId: string } | null>(null);

  const isoDate = (value: unknown) => String(value || '').match(/\d{4}-\d{2}-\d{2}/)?.[0] || '';
  const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const monthLabel = $derived(monthCursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
  const weekDays = $derived(startOfWeek === 'monday' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  const calendarDays = $derived.by(() => {
    const first = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1);
    const weekday = first.getDay();
    const offset = startOfWeek === 'monday' ? (weekday + 6) % 7 : weekday;
    const start = new Date(first);
    start.setDate(first.getDate() - offset);
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  });

  // Gather all scheduled tasks from databases
  let scheduledTasks = $derived.by(() => {
    const list: { id: string; title: string; date: string; owner: string; pageId: string; databaseTitle: string }[] = [];
    pages.forEach((p) => {
      if (p.databaseConfig) {
        p.databaseConfig.records.forEach((r) => {
          const date = isoDate(r.values['prop-date']);
          if (date) {
            list.push({
              id: r.id,
              title: r.values['prop-title'] || 'Task',
              date,
              owner: r.values['prop-assignee'] || 'You',
              pageId: p.id,
              databaseTitle: p.title,
            });
          }
        });
      }
    });
    return list;
  });

  function changeMonth(delta: number) {
    monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + delta, 1);
  }

  function moveTask(date: Date) {
    if (!draggedTask) return;
    onUpdateRecordDate(draggedTask.pageId, draggedTask.recordId, dateKey(date));
    draggedTask = null;
  }
</script>

{#if isOpen}
  <div class="modal-backdrop" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="mac-modal glass-panel calendar-modal animate-scale-in" onclick={(e) => e.stopPropagation()}>
      <header class="modal-header">
        <div class="flex items-center gap-2">
          <span class="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500">
            <Icon name="calendar" size={18} />
          </span>
          <div>
            <h3>Workspace Calendar</h3>
            <p class="text-xs text-muted">Live two-way view of every dated database record</p>
          </div>
        </div>
        <button class="mac-icon-btn subtle" onclick={onClose} aria-label="Close">
          <Icon name="x" size={15} />
        </button>
      </header>

      <div class="modal-body space-y-4">
        <div class="calendar-controls flex items-center justify-between">
          <div class="flex items-center gap-2">
            <button class="mac-icon-btn" onclick={() => changeMonth(-1)} aria-label="Previous month">
              <Icon name="arrow-left" size={14} />
            </button>
            <strong class="text-sm">{monthLabel}</strong>
            <button class="mac-icon-btn" onclick={() => changeMonth(1)} aria-label="Next month">
              <Icon name="arrow-right" size={14} />
            </button>
          </div>
          <span class="text-xs text-muted">
            {scheduledTasks.length} Scheduled items across workspace
          </span>
        </div>

        <div class="calendar-grid border border-white/10 rounded-2xl overflow-hidden bg-white/5">
          <div class="grid grid-cols-7 bg-white/5 border-b border-white/10 text-center py-2 text-xs font-semibold text-muted">
            {#each weekDays as day}
              <div>{day}</div>
            {/each}
          </div>
          <div class="grid grid-cols-7 gap-px bg-white/10">
            {#each calendarDays as day (dateKey(day))}
              {@const matches = scheduledTasks.filter((task) => task.date === dateKey(day))}
              <div
                class="cal-cell {day.getMonth() !== monthCursor.getMonth() ? 'outside-month' : ''} bg-neutral-900/40 p-2 min-h-20 flex flex-col justify-between"
                role="gridcell"
                tabindex="0"
                ondragover={(event) => event.preventDefault()}
                ondrop={(event) => { event.preventDefault(); moveTask(day); }}
              >
                <span class="text-xs text-muted font-mono">{day.getDate()}</span>
                <div class="space-y-1">
                  {#each matches.slice(0, 2) as task (task.id)}
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    <div
                      class="cal-event-badge text-xs p-1 rounded bg-indigo-500/20 text-indigo-300 truncate cursor-pointer hover:bg-indigo-500/30"
                      draggable="true"
                      role="button"
                      tabindex="0"
                      ondragstart={() => (draggedTask = { pageId: task.pageId, recordId: task.id })}
                      ondragend={() => (draggedTask = null)}
                      onclick={() => {
                        onSelectPage(task.pageId);
                        onClose();
                      }}
                      onkeydown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onSelectPage(task.pageId);
                          onClose();
                        }
                      }}
                      title="{task.title} · {task.databaseTitle} · {task.owner}"
                    >
                      {task.title}
                    </div>
                  {/each}
                </div>
              </div>
            {/each}
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}
