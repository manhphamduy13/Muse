<script lang="ts">
  import type { NotionAgent, Page } from '../../types';
  import { streamAIResponse } from '../../lib/aiStream';
  import Icon from '../Icon.svelte';
  import IconPicker from '../IconPicker.svelte';

  let {
    isOpen = false,
    onClose,
    agents = [],
    pages = [],
    customApiKey,
    onUpdateAgents,
    onNotify,
  } = $props<{
    isOpen: boolean;
    onClose: () => void;
    agents: NotionAgent[];
    pages: Page[];
    customApiKey?: string;
    onUpdateAgents: (updated: NotionAgent[]) => void;
    onNotify: (msg: string, type: 'info' | 'success' | 'error') => void;
  }>();

  let name = $state('');
  let icon = $state('🤖');
  let description = $state('');
  let systemPrompt = $state('');
  let schedule = $state('Daily at 09:00');
  let runningAgentId = $state<string | null>(null);
  let agentResults = $state<Record<string, string>>({});
  let iconPickerTarget = $state<'new' | string | null>(null);

  function selectAgentIcon(selected: string) {
    if (iconPickerTarget === 'new') {
      icon = selected;
    } else if (iconPickerTarget) {
      onUpdateAgents(agents.map((agent) => agent.id === iconPickerTarget ? { ...agent, icon: selected } : agent));
      onNotify('Agent icon updated.', 'success');
    }
    iconPickerTarget = null;
  }

  function handleCreateAgent(e: Event) {
    e.preventDefault();
    if (!name.trim()) return;

    const newAgent: NotionAgent = {
      id: `agent-${Date.now()}`,
      name: name.trim(),
      icon,
      description: description.trim() || 'Custom autonomous Muse agent',
      systemPrompt: systemPrompt.trim() || 'Monitor workspace and report anomalies.',
      schedule,
      status: 'idle',
      runCount: 0,
    };

    onUpdateAgents([newAgent, ...agents]);
    name = '';
    description = '';
    systemPrompt = '';
    onNotify(`Agent profile "${newAgent.name}" saved.`, 'success');
  }

  function handleRunAgent(agent: NotionAgent) {
    runningAgentId = agent.id;
    agentResults = { ...agentResults, [agent.id]: '' };
    onNotify(`Agent "${agent.name}" is analyzing the workspace…`, 'info');

    const finish = (result: string) => {
      runningAgentId = null;
      const updated = agents.map((a) =>
        a.id === agent.id
          ? { ...a, runCount: a.runCount + 1, lastRun: Date.now() }
          : a
      );
      onUpdateAgents(updated);
      agentResults = { ...agentResults, [agent.id]: result };
      onNotify(`Agent "${agent.name}" successfully completed run #${agent.runCount + 1}!`, 'success');
    };

    const activePages = pages.filter((page) => !page.isTrash);
    const context = activePages
      .map((page) => `${page.title}: ${page.content.replace(/<[^>]*>/g, ' ').slice(0, 1000)}`)
      .join('\n\n');

    if (!customApiKey) {
      const databases = activePages.filter((page) => page.pageType === 'database').length;
      const stale = activePages.filter((page) => Date.now() - page.updatedAt > 30 * 86400000).length;
      finish(`Local audit: ${activePages.length} active pages, ${databases} databases, ${stale} pages older than 30 days. Add a Gemini API key for semantic analysis.`);
      return;
    }

    let generated = '';
    streamAIResponse({
      action: 'custom',
      prompt: `${agent.systemPrompt}\nReturn a concise workspace report with findings and next actions.`,
      context,
      customApiKey,
      onChunk: (_chunk, accumulated) => {
        generated = accumulated;
        agentResults = { ...agentResults, [agent.id]: accumulated };
      },
      onDone: (fullText) => finish(fullText),
      onError: (error) => {
        runningAgentId = null;
        agentResults = { ...agentResults, [agent.id]: error.message };
        onNotify(`Agent run failed: ${error.message}`, 'error');
      },
    });
  }

  function handleDeleteAgent(id: string) {
    const updated = agents.filter((a) => a.id !== id);
    onUpdateAgents(updated);
    onNotify('Agent removed', 'info');
  }
</script>

{#if isOpen}
  <div class="modal-backdrop" onclick={onClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="mac-modal glass-panel custom-agents-modal animate-scale-in" onclick={(e) => e.stopPropagation()}>
      <header class="modal-header">
        <div class="flex items-center gap-2">
          <span class="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-500">
            <Icon name="bot" size={18} />
          </span>
          <div>
            <h3>Workspace Agents</h3>
            <p class="text-xs text-muted">Reusable analysis profiles that you run when you need a workspace report</p>
          </div>
        </div>
        <button class="mac-icon-btn subtle" onclick={onClose} aria-label="Close">
          <Icon name="x" size={15} />
        </button>
      </header>

      <div class="modal-body space-y-4">
        <div class="agent-help-card">
          <Icon name="shield-check" size={15} />
          <div>
            <strong>What these buttons do</strong>
            <p><b>Save Agent</b> stores its instructions on this device. <b>Run</b> reads active pages and returns findings without changing your notes. With a Gemini key it performs semantic analysis; without one it runs a local page and database audit. The schedule is a label for planning and does not run while Muse is closed.</p>
          </div>
        </div>

        <!-- Agent list -->
        <div class="agents-grid grid grid-cols-1 md:grid-cols-2 gap-3">
          {#if agents.length === 0}
            <div class="agent-empty-state">
              <Icon name="bot" size={20} />
              <strong>No agent profiles yet</strong>
              <span>Create one below, then use Run whenever you want a fresh report.</span>
            </div>
          {/if}
          {#each agents as agent (agent.id)}
            {@const isRunning = runningAgentId === agent.id}
            <div class="agent-card p-3 rounded-xl bg-white/5 border border-white/10 flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <div class="flex items-center gap-2">
                    <button type="button" class="agent-icon-edit" onclick={() => (iconPickerTarget = agent.id)} title="Đổi icon agent">{agent.icon}</button>
                    <strong class="text-xs">{agent.name}</strong>
                  </div>
                  <span class="status-pill {isRunning ? 'running' : 'idle'}">
                    {isRunning ? 'Running…' : 'Idle'}
                  </span>
                </div>
                <p class="text-xs text-muted leading-relaxed line-clamp-2">{agent.description}</p>
                {#if agentResults[agent.id]}
                  <p class="agent-result mt-2 text-xs text-secondary leading-relaxed">{agentResults[agent.id]}</p>
                {/if}
              </div>

              <div class="agent-card-footer mt-3 pt-2.5 border-t border-white/5 flex items-center justify-between">
                <span class="text-xs text-muted flex items-center gap-1">
                  <Icon name="clock" size={11} /> {agent.schedule}
                </span>
                <div class="flex items-center gap-1.5">
                  <button
                    class="mac-btn compact primary"
                    disabled={isRunning}
                    onclick={() => handleRunAgent(agent)}
                    title="Run now"
                  >
                    {#if isRunning}
                      <Icon name="refresh-cw" size={11} className="animate-spin" />
                    {:else}
                      <Icon name="play" size={11} />
                    {/if}
                    <span>Run</span>
                  </button>
                  <button
                    class="danger p-1 hover:text-red-400"
                    onclick={() => handleDeleteAgent(agent.id)}
                    title="Delete Agent"
                  >
                    <Icon name="trash" size={12} />
                  </button>
                </div>
              </div>
            </div>
          {/each}
        </div>

        {#if iconPickerTarget && iconPickerTarget !== 'new'}
          <section class="embedded-icon-editor">
            <header><strong>Choose an agent icon</strong><button class="mac-icon-btn subtle" onclick={() => (iconPickerTarget = null)} aria-label="Close"><Icon name="x" size={13} /></button></header>
            <IconPicker value={agents.find((agent) => agent.id === iconPickerTarget)?.icon || ''} onSelect={selectAgentIcon} />
          </section>
        {/if}

        <!-- Create new agent form -->
        <form onsubmit={handleCreateAgent} class="create-agent-box p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3">
          <h4 class="text-xs font-semibold text-muted uppercase">Create an analysis profile</h4>
          <div class="grid grid-cols-3 gap-2">
            <div class="form-row">
              <label for="agent-icon">Icon</label>
              <button id="agent-icon" type="button" class="agent-icon-select" onclick={() => (iconPickerTarget = iconPickerTarget === 'new' ? null : 'new')} title="Choose icon">{icon}</button>
            </div>
            <div class="form-row col-span-2">
              <label for="agent-name">Agent Name</label>
              <input
                id="agent-name"
                type="text"
                placeholder="e.g. Weekly Roadmap Digest"
                bind:value={name}
                required
              />
            </div>
          </div>

          {#if iconPickerTarget === 'new'}
            <section class="embedded-icon-editor">
              <header><strong>Choose an icon for the new agent</strong><button type="button" class="mac-icon-btn subtle" onclick={() => (iconPickerTarget = null)} aria-label="Close"><Icon name="x" size={13} /></button></header>
              <IconPicker value={icon} onSelect={selectAgentIcon} />
            </section>
          {/if}

          <div class="form-row">
            <label for="agent-desc">Description & Purpose</label>
            <input
              id="agent-desc"
              type="text"
              placeholder="What should this agent analyze?"
              bind:value={description}
            />
          </div>

          <div class="form-row">
            <label for="agent-prompt">System Directive (Prompt)</label>
            <textarea
              id="agent-prompt"
              rows={2}
              placeholder="Direct the AI agent behavior…"
              bind:value={systemPrompt}
            ></textarea>
          </div>

          <button type="submit" class="mac-btn primary w-full">
            <Icon name="plus" size={14} /> Save Agent
          </button>
        </form>
      </div>
    </div>
  </div>
{/if}
