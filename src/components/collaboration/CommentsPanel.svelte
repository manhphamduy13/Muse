<script lang="ts">
  import type { Page, PageComment, CommentReply } from '../../types';
  import Icon from '../Icon.svelte';

  let {
    page,
    isOpen = false,
    onClose,
    onUpdatePage,
    onNotify,
  } = $props<{
    page: Page;
    isOpen: boolean;
    onClose: () => void;
    onUpdatePage: (updated: Partial<Page>) => void;
    onNotify: (msg: string, type: 'info' | 'success' | 'error') => void;
  }>();

  let comments = $derived(page?.comments || []);
  let newCommentText = $state('');
  let replyTextMap = $state<Record<string, string>>({});

  function handleAddComment(e: Event) {
    e.preventDefault();
    if (!newCommentText.trim() || !page) return;

    const newComment: PageComment = {
      id: `comm-${Date.now()}`,
      author: 'Minh Pham',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
      content: newCommentText.trim(),
      timestamp: Date.now(),
      resolved: false,
      replies: [],
    };

    onUpdatePage({ comments: [...comments, newComment] });
    newCommentText = '';
    onNotify('Comment posted!', 'success');
  }

  function handleToggleResolve(commentId: string) {
    if (!page) return;
    const updated = comments.map((c) =>
      c.id === commentId ? { ...c, resolved: !c.resolved } : c
    );
    onUpdatePage({ comments: updated });
  }

  function handleAddReply(commentId: string) {
    if (!page) return;
    const text = replyTextMap[commentId];
    if (!text || !text.trim()) return;

    const newReply: CommentReply = {
      id: `rep-${Date.now()}`,
      author: 'Minh Pham',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
      content: text.trim(),
      timestamp: Date.now(),
    };

    const updated = comments.map((c) => {
      if (c.id === commentId) {
        return {
          ...c,
          replies: [...(c.replies || []), newReply],
        };
      }
      return c;
    });

    onUpdatePage({ comments: updated });
    replyTextMap = { ...replyTextMap, [commentId]: '' };
  }
</script>

{#if isOpen && page}
  <div class="comments-panel-drawer glass-panel animate-scale-in">
    <header class="comments-header flex items-center justify-between p-3.5 border-b border-white/10">
      <div class="flex items-center gap-2">
        <div class="text-accent">
          <Icon name="message-square" size={16} />
        </div>
        <strong>Page Discussion ({comments.length})</strong>
      </div>
      <button class="mac-icon-btn subtle" onclick={onClose} aria-label="Close">
        <Icon name="x" size={14} />
      </button>
    </header>

    <!-- Comments List -->
    <div class="comments-scroll-list p-3.5 space-y-3.5 flex-1 overflow-y-auto">
      {#if comments.length === 0}
        <p class="text-xs text-muted text-center py-8">No comments yet. Start the conversation!</p>
      {:else}
        {#each comments as c (c.id)}
          <div class="comment-card p-3 rounded-xl bg-white/5 border border-white/10 {c.resolved ? 'opacity-60' : ''}">
            <div class="flex items-center justify-between mb-1.5">
              <div class="flex items-center gap-2">
                <img src={c.avatar} alt={c.author} class="w-5 h-5 rounded-full object-cover" />
                <strong class="text-xs">{c.author}</strong>
                <span class="text-xs text-muted font-normal">
                  {new Date(c.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <button
                class="mac-btn compact {c.resolved ? 'text-emerald-400' : 'text-muted'}"
                onclick={() => handleToggleResolve(c.id)}
                title={c.resolved ? 'Reopen comment' : 'Mark as resolved'}
              >
                <Icon name="check" size={11} /> {c.resolved ? 'Resolved' : 'Resolve'}
              </button>
            </div>

            <p class="text-xs text-secondary leading-relaxed pl-7">{c.content}</p>

            <!-- Replies -->
            {#if c.replies && c.replies.length > 0}
              <div class="replies-list mt-2.5 pl-7 space-y-2 border-l border-white/10 ml-2">
                {#each c.replies as rep (rep.id)}
                  <div class="reply-bubble text-xs">
                    <div class="flex items-center gap-1.5 mb-0.5">
                      <img src={rep.avatar} alt={rep.author} class="w-4 h-4 rounded-full object-cover" />
                      <strong class="text-accent">{rep.author}</strong>
                      <span class="text-muted font-normal">
                        {new Date(rep.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p class="text-secondary pl-5">{rep.content}</p>
                  </div>
                {/each}
              </div>
            {/if}

            <!-- Reply Input -->
            {#if !c.resolved}
              <div class="reply-input-row mt-2 pl-7 flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Reply…"
                  class="text-xs bg-white/5 border border-white/10 rounded-lg px-2 py-1 flex-1 outline-none text-neutral-200"
                  bind:value={replyTextMap[c.id]}
                  onkeydown={(e) => {
                    if (e.key === 'Enter') handleAddReply(c.id);
                  }}
                />
                <button
                  class="mac-btn compact primary"
                  onclick={() => handleAddReply(c.id)}
                  aria-label="Send reply"
                >
                  <Icon name="send" size={11} />
                </button>
              </div>
            {/if}
          </div>
        {/each}
      {/if}
    </div>

    <!-- Add New Comment -->
    <form onsubmit={handleAddComment} class="add-comment-footer p-3 border-t border-white/10 flex items-center gap-2">
      <input
        type="text"
        placeholder="Add a comment… Use @ to mention"
        bind:value={newCommentText}
        class="text-xs bg-white/5 border border-white/10 rounded-xl px-3 py-2 flex-1 outline-none text-neutral-200"
      />
      <button type="submit" class="mac-btn primary compact" aria-label="Add comment">
        <Icon name="send" size={12} />
      </button>
    </form>
  </div>
{/if}
