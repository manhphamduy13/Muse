export interface StreamAIOptions {
  prompt?: string;
  action: 'continue' | 'summarize' | 'improve' | 'fix_spelling' | 'change_tone' | 'brainstorm' | 'translate' | 'custom';
  context?: string;
  tone?: string;
  language?: string;
  customApiKey?: string;
  onChunk: (chunk: string, accumulated: string) => void;
  onDone?: (fullText: string) => void;
  onError?: (err: Error) => void;
}

export function streamAIResponse(options: StreamAIOptions): () => void {
  const controller = new AbortController();
  const signal = controller.signal;

  (async () => {
    try {
      const response = await fetch('/api/ai/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: options.prompt,
          action: options.action,
          context: options.context,
          tone: options.tone,
          language: options.language,
          customApiKey: options.customApiKey,
        }),
        signal,
      });

      if (!response.ok) {
        let errMsg = `AI request failed (${response.status})`;
        try {
          const errJson = await response.json();
          if (errJson.error) errMsg = errJson.error;
        } catch {
          const errText = await response.text();
          if (errText) errMsg = errText;
        }
        throw new Error(errMsg);
      }

      if (!response.body) {
        throw new Error('Streaming is not supported by this browser.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let accumulated = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        accumulated += text;
        options.onChunk(text, accumulated);
      }

      options.onDone?.(accumulated);
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log('AI Generation aborted by user.');
        return;
      }
      console.error('AI Stream failed:', err);
      options.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  })();

  // Return cancel function
  return () => {
    controller.abort();
  };
}
