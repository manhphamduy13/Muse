<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { DatabaseProperty, Page } from '../../types';
  import ConfirmationDialog from '../ConfirmationDialog.svelte';
  import Icon from '../Icon.svelte';

  let {
    isOpen = false,
    onClose,
    pages = [],
    onSelectPage,
    onCreateRecord,
    onUpdateRecord,
    onDeleteRecord,
    startOfWeek = 'monday',
  } = $props<{
    isOpen: boolean;
    onClose: () => void;
    pages: Page[];
    onSelectPage: (id: string) => void;
    onCreateRecord: (pageId: string, values: Record<string, unknown>) => void;
    onUpdateRecord: (pageId: string, recordId: string, values: Record<string, unknown>) => void;
    onDeleteRecord: (pageId: string, recordId: string) => void;
    startOfWeek?: 'monday' | 'sunday';
  }>();

  type CalendarTask = {
    id: string;
    title: string;
    date: string;
    owner: string;
    pageId: string;
    databaseTitle: string;
    datePropertyId: string;
    datePropertyName: string;
    titlePropertyId: string;
    values: Record<string, unknown>;
    properties: DatabaseProperty[];
  };

  type EventDraft = {
    mode: 'create' | 'edit';
    pageId: string;
    recordId?: string;
    datePropertyId: string;
    values: Record<string, unknown>;
  };

  let monthCursor = $state(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  let draggedTask = $state<{ pageId: string; recordId: string; datePropertyId: string } | null>(null);
  let draft = $state<EventDraft | null>(null);
  let formError = $state('');
  let deleteConfirmationOpen = $state(false);
  let dialogElement = $state<HTMLDialogElement | null>(null);

  onMount(async () => {
    await tick();
    if (isOpen && dialogElement && !dialogElement.open) {
      dialogElement.showModal();
      dialogElement.focus();
    }
    return () => {
      if (dialogElement?.open) dialogElement.close();
    };
  });

  const isoDate = (value: unknown) => String(value || '').match(/\d{4}-\d{2}-\d{2}/)?.[0] || '';
  const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const taskKey = (task: CalendarTask) => `${task.pageId}:${task.id}:${task.datePropertyId}`;
  const monthLabel = $derived(monthCursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
  const weekDays = $derived(startOfWeek === 'monday' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  const calendarDays = $derived.by(() => {
    const first = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1);
    const offset = startOfWeek === 'monday' ? (first.getDay() + 6) % 7 : first.getDay();
    const start = new Date(first);
    start.setDate(first.getDate() - offset);
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  });

  let databasePages = $derived(
    (Array.isArray(pages) ? pages : []).filter((page) =>
      page.pageType === 'database' && page.databaseConfig?.properties?.some((property) => property.type === 'date')
    )
  );

  let scheduledTasks = $derived.by(() => {
    const list: CalendarTask[] = [];
    for (const page of databasePages) {
      const records = page.databaseConfig?.records || [];
      const properties = page.databaseConfig?.properties || [];
      const titleProperty = properties.find((property) => property.type === 'title');
      const ownerProperty = properties.find((property) => property.type === 'person');
      for (const record of records) {
        const values = record?.values && typeof record.values === 'object' ? record.values : {};
        for (const dateProperty of properties.filter((property) => property.type === 'date')) {
          const date = isoDate(values[dateProperty.id]);
          if (!date) continue;
          list.push({
            id: String(record.id),
            title: String(values[titleProperty?.id || 'prop-title'] || 'Untitled event'),
            date,
            owner: String(values[ownerProperty?.id || 'prop-assignee'] || 'Unassigned'),
            pageId: page.id,
            databaseTitle: page.title || 'Database',
            datePropertyId: dateProperty.id,
            datePropertyName: dateProperty.name || 'Date',
            titlePropertyId: titleProperty?.id || 'prop-title',
            values,
            properties,
          });
        }
      }
    }
    return list;
  });

  let tasksByDate = $derived.by(() => {
    const grouped = new Map<string, CalendarTask[]>();
    for (const task of scheduledTasks) {
      const matches = grouped.get(task.date);
      if (matches) matches.push(task);
      else grouped.set(task.date, [task]);
    }
    return grouped;
  });

  function currentDraftPage() {
    return draft ? databasePages.find((page) => page.id === draft?.pageId) : undefined;
  }

  function draftProperties() {
    return currentDraftPage()?.databaseConfig?.properties || [];
  }

  function titlePropertyId() {
    return draftProperties().find((property) => property.type === 'title')?.id || 'prop-title';
  }

  function beginCreate(date = dateKey(new Date())) {
    const page = databasePages[0];
    if (!page) {
      formError = 'Create a database with a Date property before adding calendar events.';
      return;
    }
    const properties = page.databaseConfig?.properties || [];
    const dateProperty = properties.find((property) => property.type === 'date');
    const titleProperty = properties.find((property) => property.type === 'title');
    const personProperty = properties.find((property) => property.type === 'person');
    if (!dateProperty) return;
    draft = {
      mode: 'create',
      pageId: page.id,
      datePropertyId: dateProperty.id,
      values: {
        [titleProperty?.id || 'prop-title']: 'Untitled event',
        [dateProperty.id]: date,
        ...(personProperty ? { [personProperty.id]: 'You' } : {}),
      },
    };
    formError = '';
  }

  function changeDraftDatabase(pageId: string) {
    const page = databasePages.find((item) => item.id === pageId);
    const properties = page?.databaseConfig?.properties || [];
    const dateProperty = properties.find((property) => property.type === 'date');
    const titleProperty = properties.find((property) => property.type === 'title');
    if (!draft || !page || !dateProperty) return;
    const previousDate = String(draft.values[draft.datePropertyId] || dateKey(new Date()));
    draft = {
      ...draft,
      pageId,
      datePropertyId: dateProperty.id,
      values: {
        [titleProperty?.id || 'prop-title']: String(draft.values[titlePropertyId()] || 'Untitled event'),
        [dateProperty.id]: isoDate(previousDate) || dateKey(new Date()),
      },
    };
  }

  function beginEdit(task: CalendarTask) {
    draft = {
      mode: 'edit',
      pageId: task.pageId,
      recordId: task.id,
      datePropertyId: task.datePropertyId,
      values: { ...task.values },
    };
    formError = '';
  }

  function setDraftValue(propertyId: string, value: unknown) {
    if (!draft) return;
    draft = { ...draft, values: { ...draft.values, [propertyId]: value } };
  }

  function saveDraft() {
    if (!draft) return;
    const title = String(draft.values[titlePropertyId()] || '').trim();
    const date = isoDate(draft.values[draft.datePropertyId]);
    if (!title || !date) {
      formError = 'Event title and date are required.';
      return;
    }
    const values = { ...draft.values, [titlePropertyId()]: title, [draft.datePropertyId]: date };
    if (draft.mode === 'create') onCreateRecord(draft.pageId, values);
    else if (draft.recordId) onUpdateRecord(draft.pageId, draft.recordId, values);
    draft = null;
    formError = '';
  }

  function removeDraft() {
    if (!draft?.recordId) return;
    deleteConfirmationOpen = true;
  }

  function confirmDelete() {
    if (!draft?.recordId) return;
    onDeleteRecord(draft.pageId, draft.recordId);
    deleteConfirmationOpen = false;
    draft = null;
  }

  function changeMonth(delta: number) {
    monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + delta, 1);
  }

  function moveTask(date: Date) {
    if (!draggedTask) return;
    const task = scheduledTasks.find((item) => item.pageId === draggedTask?.pageId && item.id === draggedTask?.recordId);
    if (task) onUpdateRecord(task.pageId, task.id, { ...task.values, [task.datePropertyId]: dateKey(date) });
    draggedTask = null;
  }

  function displayValue(property: DatabaseProperty, value: unknown) {
    if (value === null || value === undefined || value === '') return '—';
    if (property.type === 'checkbox') return value ? 'Yes' : 'No';
    if (property.type === 'select' || property.type === 'status') return property.options?.find((option) => option.id === value)?.name || String(value);
    if (Array.isArray(value)) return value.join(', ') || '—';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }

  function handleDialogClick(event: MouseEvent) {
    if (event.target === dialogElement) onClose();
  }
</script>

<svelte:window onkeydown={(event) => { if (isOpen && event.key === 'Escape') onClose(); }} />

{#if isOpen}
  <dialog bind:this={dialogElement} class="calendar-native-dialog" aria-label="Muse Calendar" onclick={handleDialogClick} oncancel={(event) => { event.preventDefault(); onClose(); }}>
    <div class="mac-modal glass-panel calendar-modal animate-scale-in">
      <header class="modal-header">
        <div class="flex items-center gap-2">
          <span class="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500"><Icon name="calendar" size={18} /></span>
          <div><h3>Workspace Calendar</h3><p class="text-xs text-muted">Live SQLite-backed view of every dated database record</p></div>
        </div>
        <button class="mac-icon-btn subtle" onclick={onClose} aria-label="Close"><Icon name="x" size={15} /></button>
      </header>

      <div class="modal-body space-y-4">
        <div class="calendar-controls flex items-center justify-between">
          <div class="flex items-center gap-2">
            <button class="mac-icon-btn" onclick={() => changeMonth(-1)} aria-label="Previous month"><Icon name="arrow-left" size={14} /></button>
            <strong class="text-sm">{monthLabel}</strong>
            <button class="mac-icon-btn" onclick={() => changeMonth(1)} aria-label="Next month"><Icon name="arrow-right" size={14} /></button>
          </div>
          <div class="calendar-toolbar-actions">
            <span class="text-xs text-muted">{scheduledTasks.length} scheduled</span>
            <button class="primary-button" onclick={() => beginCreate()} disabled={!databasePages.length}><Icon name="plus" size={13} /> New event</button>
          </div>
        </div>

        {#if formError && !draft}<p class="calendar-form-error" role="alert">{formError}</p>{/if}

        <div class="calendar-main-layout" class:with-details={Boolean(draft)}>
          <div class="calendar-grid border border-white/10 rounded-2xl overflow-hidden bg-white/5" role="grid">
            <div class="grid grid-cols-7 bg-white/5 border-b border-white/10 text-center py-2 text-xs font-semibold text-muted" role="row">
              {#each weekDays as day}<div role="columnheader">{day}</div>{/each}
            </div>
            <div class="grid grid-cols-7 gap-px bg-white/10">
              {#each calendarDays as day (dateKey(day))}
                {@const matches = tasksByDate.get(dateKey(day)) || []}
                <div class="cal-cell {day.getMonth() !== monthCursor.getMonth() ? 'outside-month' : ''} bg-neutral-900/40 p-2 min-h-20 flex flex-col" role="gridcell" tabindex="0" ondragover={(event) => event.preventDefault()} ondrop={(event) => { event.preventDefault(); moveTask(day); }} ondblclick={() => beginCreate(dateKey(day))}>
                  <div class="calendar-cell-head"><span class="text-xs text-muted font-mono">{day.getDate()}</span><button onclick={() => beginCreate(dateKey(day))} aria-label="Add event on {dateKey(day)}" title="Add event"><Icon name="plus" size={10} /></button></div>
                  <div class="space-y-1 calendar-cell-events">
                    {#each matches.slice(0, 3) as task (taskKey(task))}
                      <button class="cal-event-badge text-xs p-1 rounded bg-indigo-500/20 text-indigo-300 truncate hover:bg-indigo-500/30" draggable="true" ondragstart={() => (draggedTask = { pageId: task.pageId, recordId: task.id, datePropertyId: task.datePropertyId })} ondragend={() => (draggedTask = null)} onclick={(event) => { event.stopPropagation(); beginEdit(task); }} title="{task.title} · {task.databaseTitle} · {task.owner}">{task.title}</button>
                    {/each}
                    {#if matches.length > 3}<span class="calendar-more-count">+{matches.length - 3} more</span>{/if}
                  </div>
                </div>
              {/each}
            </div>
          </div>

          {#if draft}
            {@const activePage = currentDraftPage()}
            {@const properties = draftProperties()}
            <section class="calendar-event-details" aria-label={draft.mode === 'create' ? 'Create event' : 'Edit event'}>
              <header><div><span class="calendar-detail-eyebrow">{draft.mode === 'create' ? 'New database event' : activePage?.title}</span><h4>{draft.mode === 'create' ? 'Create event' : String(draft.values[titlePropertyId()] || 'Untitled event')}</h4></div><button class="mac-icon-btn subtle" onclick={() => (draft = null)} aria-label="Close event editor"><Icon name="x" size={14} /></button></header>

              <div class="calendar-detail-grid">
                {#if draft.mode === 'create'}
                  <label class="calendar-detail-field calendar-detail-wide"><span>Database</span><select value={draft.pageId} onchange={(event) => changeDraftDatabase((event.currentTarget as HTMLSelectElement).value)}>{#each databasePages as page}<option value={page.id}>{page.title}</option>{/each}</select></label>
                {:else}
                  <div class="calendar-detail-field calendar-detail-wide"><span>Database</span><strong>{activePage?.title}</strong></div>
                {/if}

                {#each properties as property (property.id)}
                  <label class="calendar-detail-field" class:calendar-detail-wide={property.type === 'title' || property.type === 'text' || property.type === 'ai_autofill'}>
                    <span>{property.name}</span>
                    {#if property.type === 'checkbox'}
                      <input type="checkbox" checked={Boolean(draft.values[property.id])} onchange={(event) => setDraftValue(property.id, (event.currentTarget as HTMLInputElement).checked)} />
                    {:else if property.type === 'select' || property.type === 'status'}
                      <select value={String(draft.values[property.id] || '')} onchange={(event) => setDraftValue(property.id, (event.currentTarget as HTMLSelectElement).value)}><option value="">None</option>{#each property.options || [] as option}<option value={option.id}>{option.name}</option>{/each}</select>
                    {:else if property.type === 'date'}
                      <input type="date" value={isoDate(draft.values[property.id])} onchange={(event) => setDraftValue(property.id, (event.currentTarget as HTMLInputElement).value)} />
                    {:else if property.type === 'number'}
                      <input type="number" value={Number(draft.values[property.id] || 0)} oninput={(event) => setDraftValue(property.id, Number((event.currentTarget as HTMLInputElement).value))} />
                    {:else}
                      <input type={property.type === 'email' ? 'email' : property.type === 'url' ? 'url' : 'text'} value={displayValue(property, draft.values[property.id]) === '—' ? '' : displayValue(property, draft.values[property.id])} oninput={(event) => setDraftValue(property.id, (event.currentTarget as HTMLInputElement).value)} />
                    {/if}
                  </label>
                {/each}
              </div>

              {#if formError}<p class="calendar-form-error" role="alert">{formError}</p>{/if}
              <footer class="calendar-detail-actions">
                {#if draft.mode === 'edit'}<button class="calendar-delete-button" onclick={removeDraft}><Icon name="trash" size={12} /> Delete</button>{/if}
                <span></span>
                {#if draft.mode === 'edit'}<button class="mac-btn compact" onclick={() => { onSelectPage(draft!.pageId); onClose(); }}>Open database</button>{/if}
                <button class="primary-button" onclick={saveDraft}><Icon name="check" size={12} /> {draft.mode === 'create' ? 'Create' : 'Save'}</button>
              </footer>
            </section>
          {/if}
        </div>
      </div>

      <ConfirmationDialog
        isOpen={deleteConfirmationOpen}
        title="Delete calendar event?"
        message="This event and its complete database record will be permanently removed."
        confirmLabel="Delete event"
        cancelLabel="Keep event"
        onConfirm={confirmDelete}
        onCancel={() => (deleteConfirmationOpen = false)}
      />
    </div>
  </dialog>
{/if}
