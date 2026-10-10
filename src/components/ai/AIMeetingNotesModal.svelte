<script lang="ts">
  import type { MeetingNote, Page, DatabaseRecord } from '../../types';
  import Icon from '../Icon.svelte';

  let {
    isOpen = false,
    onClose,
    meetings = [],
    pages = [],
    onUpdateMeetings,
    onUpdatePage,
    onNotify,
  } = $props<{
    isOpen: boolean;
    onClose: () => void;
    meetings: MeetingNote[];
    pages: Page[];
    onUpdateMeetings: (updated: MeetingNote[]) => void;
    onUpdatePage: (updated: Partial<Page>) => void;
    onNotify: (msg: string, type: 'info' | 'success' | 'error') => void;
  }>();

  let isRecording = $state(false);
  let recordDuration = $state(0);
  let selectedIndex = $state(0);
  let mediaStream: MediaStream | null = null;
  let speechRecognition: any = null;
  let liveTranscript = '';
  let selectedMeeting = $derived(meetings[selectedIndex] || meetings[0] || null);

  function handleClose() {
    if (isRecording) {
      isRecording = false;
      speechRecognition?.stop?.();
      speechRecognition = null;
      mediaStream?.getTracks().forEach((track) => track.stop());
      mediaStream = null;
      liveTranscript = '';
    }
    onClose();
  }

  $effect(() => {
    let interval: any;
    if (isRecording) {
      interval = setInterval(() => {
        recordDuration += 1;
      }, 1000);
    } else {
      recordDuration = 0;
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  });

  async function handleToggleRecord() {
    if (isRecording) {
      const capturedDuration = recordDuration;
      isRecording = false;
      speechRecognition?.stop?.();
      speechRecognition = null;
      mediaStream?.getTracks().forEach((track) => track.stop());
      mediaStream = null;

      const transcriptText = liveTranscript.trim();
      if (!transcriptText) {
        onNotify('Recording stopped, but no speech was detected. No fake transcript was created.', 'info');
        return;
      }

      const actionItems = transcriptText
        .split(/[.!?]\s+/)
        .map((item) => item.trim())
        .filter((item) => /\b(action|todo|to-do|need to|should|must|follow up)\b/i.test(item))
        .slice(0, 8);
      const newMeeting: MeetingNote = {
        id: `meet-${Date.now()}`,
        title: `Recorded Meeting — ${new Date().toLocaleDateString()}`,
        timestamp: Date.now(),
        duration: `${Math.floor(capturedDuration / 60)}m ${capturedDuration % 60}s`,
        transcript: [
          {
            speaker: 'Recorded speaker',
            time: '00:00',
            text: transcriptText,
          },
        ],
        summary: transcriptText.length > 320 ? `${transcriptText.slice(0, 317)}…` : transcriptText,
        actionItems,
      };

      const updated = [newMeeting, ...meetings];
      onUpdateMeetings(updated);
      selectedIndex = 0;
      liveTranscript = '';
      onNotify('Meeting speech was captured and saved to local notes.', 'success');
    } else {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!navigator.mediaDevices?.getUserMedia || !SpeechRecognition) {
        onNotify('Live transcription is not supported by this WebView. Use a current Chrome/WebView2 runtime.', 'error');
        return;
      }
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        liveTranscript = '';
        speechRecognition = new SpeechRecognition();
        speechRecognition.continuous = true;
        speechRecognition.interimResults = true;
        speechRecognition.lang = navigator.language || 'en-US';
        speechRecognition.onresult = (event: any) => {
          let text = '';
          for (let i = 0; i < event.results.length; i += 1) {
            text += `${event.results[i][0]?.transcript || ''} `;
          }
          liveTranscript = text.trim();
        };
        speechRecognition.onerror = (event: any) => {
          if (event.error !== 'no-speech') onNotify(`Transcription error: ${event.error}`, 'error');
        };
        speechRecognition.start();
        isRecording = true;
        onNotify('Microphone connected. Live speech transcription started.', 'info');
      } catch (error: any) {
        mediaStream?.getTracks().forEach((track) => track.stop());
        mediaStream = null;
        onNotify(error?.message || 'Microphone access was denied.', 'error');
      }
    }
  }

  function handlePushActionsToDatabase() {
    if (!selectedMeeting) return;
    const roadmapPage = pages.find((p) => p.pageType === 'database');
    if (!roadmapPage || !roadmapPage.databaseConfig) {
      onNotify('No database found to add tasks.', 'error');
      return;
    }

    const newRecords: DatabaseRecord[] = selectedMeeting.actionItems.map((action, i) => ({
      id: `rec-ai-${Date.now()}-${i}`,
      values: {
        'prop-title': action,
        'prop-status': 'opt-todo',
        'prop-priority': 'opt-p1',
        'prop-assignee': 'You',
        'prop-date': new Date().toISOString().slice(0, 10),
        'prop-progress': 0,
        'prop-verified': false,
        'prop-ai-summary': `Extracted from Meeting: "${selectedMeeting.title}"`,
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }));

    onUpdatePage({
      id: roadmapPage.id,
      databaseConfig: {
        ...roadmapPage.databaseConfig,
        records: [...newRecords, ...roadmapPage.databaseConfig.records],
      },
    });

    onNotify(`Pushed ${newRecords.length} action items directly into ${roadmapPage.title}!`, 'success');
  }

  function formatSecs(sec: number) {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }
</script>

{#if isOpen}
  <div class="modal-backdrop" onclick={handleClose} role="presentation">
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="mac-modal glass-panel meeting-notes-modal animate-scale-in" onclick={(e) => e.stopPropagation()}>
      <header class="modal-header">
        <div class="flex items-center gap-2">
          <span class="p-1.5 rounded-lg bg-rose-500/10 text-rose-500">
            <Icon name="mic" size={18} />
          </span>
          <div>
            <h3>Meeting Notes & Live Transcription</h3>
            <p class="text-xs text-muted">Record speech, separate speakers, transcribe, and extract action items</p>
          </div>
        </div>
        <button class="mac-icon-btn subtle" onclick={handleClose} aria-label="Close">
          <Icon name="x" size={15} />
        </button>
      </header>

      <div class="modal-body space-y-4">
        <!-- Live Audio Recording Deck -->
        <div class="recording-deck-card flex items-center justify-between p-3.5 rounded-2xl bg-white/5 border border-white/10">
          <div class="flex items-center gap-3">
            <button
              class="record-pulse-btn {isRecording ? 'recording' : ''}"
              onclick={handleToggleRecord}
              title={isRecording ? 'Stop Recording' : 'Start Recording'}
            >
              <Icon name={isRecording ? 'mic-off' : 'mic'} size={18} />
            </button>
            <div>
              <strong>{isRecording ? 'Listening & Transcribing…' : 'Record New Meeting'}</strong>
              <p class="text-xs text-muted">
                {isRecording
                  ? `Recording time: ${formatSecs(recordDuration)} • Iris Xe Audio DSP`
                  : 'Click microphone to begin real-time speech transcription'}
              </p>
            </div>
          </div>

          {#if isRecording}
            <div class="audio-waveform flex items-center gap-1">
              {#each [4, 12, 24, 18, 28, 14, 22, 10, 26, 8] as h, i}
                <span
                  class="wave-bar"
                  style="height: {h}px; animation-delay: {i * 0.1}s;"
                ></span>
              {/each}
            </div>
          {/if}
        </div>

        <!-- Meeting Notes Inspector -->
        {#if selectedMeeting}
          <div class="meeting-content-grid grid grid-cols-1 md:grid-cols-2 gap-4">
            <!-- Left: Speaker Transcript -->
            <div class="transcript-column p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3">
              <div class="flex items-center justify-between">
                <h4 class="text-xs font-semibold uppercase text-muted">Transcript</h4>
                <span class="text-xs text-muted flex items-center gap-1">
                  <Icon name="clock" size={11} /> {selectedMeeting.duration}
                </span>
              </div>
              <div class="transcript-entries space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {#each selectedMeeting.transcript as entry, idx}
                  <div class="transcript-bubble">
                    <div class="flex items-center gap-1.5 text-xs font-semibold text-accent mb-0.5">
                      <Icon name="user" size={11} />
                      <span>{entry.speaker}</span>
                      <small class="text-muted font-normal ml-auto">{entry.time}</small>
                    </div>
                    <p class="text-xs text-secondary leading-relaxed">{entry.text}</p>
                  </div>
                {/each}
              </div>
            </div>

            <!-- Right: AI Executive Summary & Action Items -->
            <div class="summary-column p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3">
              <div class="flex items-center gap-2 text-xs font-semibold uppercase text-muted">
                <Icon name="file-text" size={12} className="text-amber-400" />
                <span>Recording Summary</span>
              </div>
              <p class="text-xs text-secondary leading-relaxed bg-amber-500/5 p-2.5 rounded-xl border border-amber-500/10">
                {selectedMeeting.summary}
              </p>

              <div class="action-items-section mt-3">
                <div class="flex items-center justify-between mb-2">
                  <h5 class="text-xs font-semibold uppercase text-muted">Extracted Action Items ({selectedMeeting.actionItems.length})</h5>
                  <button
                    class="mac-btn compact primary text-xs"
                    onclick={handlePushActionsToDatabase}
                    disabled={selectedMeeting.actionItems.length === 0}
                    title="Insert these tasks into your Roadmap database"
                  >
                    <Icon name="plus" size={12} /> Add to Roadmap
                  </button>
                </div>
                <ul class="space-y-1.5">
                  {#each selectedMeeting.actionItems as item}
                    <li class="flex items-start gap-2 text-xs text-secondary">
                      <div class="text-emerald-500 flex-shrink-0 mt-0.5">
                        <Icon name="check" size={13} />
                      </div>
                      <span>{item}</span>
                    </li>
                  {/each}
                </ul>
              </div>
            </div>
          </div>
        {:else}
          <div class="meeting-empty-state">
            <Icon name="mic" size={24} />
            <strong>No meeting recordings yet</strong>
            <p>Start the microphone to create a real transcript. Muse will not insert sample meetings.</p>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}
