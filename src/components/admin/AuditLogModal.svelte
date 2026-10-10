<script lang="ts">
  import type { AuditLogEntry } from '../../types';
  import Icon from '../Icon.svelte';
  import MacSelect from '../MacSelect.svelte';

  let {
    isOpen = false,
    onClose,
    logs = [],
    onNotify,
  } = $props<{
    isOpen: boolean;
    onClose: () => void;
    logs: AuditLogEntry[];
    onNotify: (msg: string, type: 'info' | 'success' | 'error') => void;
  }>();

  let filterAction = $state('all');

  let filtered = $derived(
    filterAction === 'all'
      ? logs
      : logs.filter((l) => l.action.toLowerCase().includes(filterAction.toLowerCase()))
  );

  function exportLogs() {
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(logs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `muse-audit-log-${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    onNotify('Audit logs exported successfully as JSON!', 'success');
  }
</script>

{#if isOpen}
  <div class="modal-backdrop" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="mac-modal glass-panel audit-modal animate-scale-in" onclick={(e) => e.stopPropagation()}>
      <header class="modal-header">
        <div class="flex items-center gap-2">
          <span class="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500">
            <Icon name="shield-check" size={18} />
          </span>
          <div>
            <h3>Enterprise Security & Audit Log</h3>
            <p class="text-xs text-muted">Local record of page changes, sharing, permissions, and backups</p>
          </div>
        </div>
        <button class="mac-icon-btn subtle" onclick={onClose} aria-label="Close">
          <Icon name="x" size={15} />
        </button>
      </header>

      <div class="modal-body space-y-4">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <div class="text-muted">
              <Icon name="filter" size={13} />
            </div>
            <MacSelect value={filterAction} onChange={(value) => (filterAction = value)} options={[
              { value: 'all', label: 'All Event Types' },
              { value: 'PAGE_VERIFIED', label: 'Page Verified' },
              { value: 'WORKSPACE_SHARED', label: 'Workspace Shared' },
              { value: 'AUTOMATION', label: 'Automation' },
              { value: 'BACKUP', label: 'Local Backup' },
            ]} />
          </div>

          <button class="mac-btn compact primary" onclick={exportLogs}>
            <Icon name="download" size={12} /> Export Audit Log
          </button>
        </div>

        <div class="audit-log-table-wrapper border border-white/10 rounded-2xl overflow-hidden bg-white/5 max-h-80 overflow-y-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-white/5 border-b border-white/10 text-muted font-semibold">
              <tr>
                <th class="p-2.5">Timestamp</th>
                <th class="p-2.5">Action</th>
                <th class="p-2.5">User</th>
                <th class="p-2.5">Target</th>
                <th class="p-2.5">Details</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              {#each filtered as l (l.id)}
                <tr class="hover:bg-white/5 transition-colors">
                  <td class="p-2.5 text-muted font-mono whitespace-nowrap">
                    {new Date(l.timestamp).toLocaleString()}
                  </td>
                  <td class="p-2.5">
                    <span class="event-badge px-2 py-0.5 rounded-md bg-white/10 font-mono text-accent">
                      {l.action}
                    </span>
                  </td>
                  <td class="p-2.5 font-medium">{l.user}</td>
                  <td class="p-2.5 text-secondary">{l.target}</td>
                  <td class="p-2.5 text-muted truncate max-w-xs">{l.details}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
{/if}
