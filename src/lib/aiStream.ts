export interface StreamAIOptions {
  prompt?: string;
  action: 'continue' | 'suggest' | 'summarize' | 'improve' | 'fix_spelling' | 'change_tone' | 'brainstorm' | 'translate' | 'custom';
  context?: string;
  tone?: string;
  language?: string;
  customApiKey?: string;
  onChunk: (chunk: string, accumulated: string) => void;
  onDone?: (fullText: string) => void;
  onError?: (err: Error) => void;
}

function friendlyAiError(raw: string) {
  if (/(?:429|503|unavailable|high demand|overloaded|try again later)/i.test(raw)) {
    return 'Muse AI is temporarily busy. It will retry once automatically; please try again in a moment if it is still unavailable.';
  }
  if (/api key|permission|unauthenticated/i.test(raw)) return 'Muse could not use this API key. Check it in Settings → Muse AI.';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 280) || 'Muse AI could not complete this request.';
}

export function streamAIResponse(options: StreamAIOptions): () => void {
  const controller = new AbortController();
  const signal = controller.signal;

  (async () => {
    try {
      if (options.customApiKey?.trim()) {
        const { GoogleGenAI } = await import('@google/genai');
        const ai = new GoogleGenAI({ apiKey: options.customApiKey.trim() });
        const instruction = [
          'You are Muse, a thoughtful workspace assistant. Answer in polished Markdown: lead with the direct answer, use short paragraphs, descriptive headings, bullets for grouped ideas, and fenced code blocks when useful. Avoid unnecessary headings and never emit HTML.',
          options.context ? `Current document context:\n${options.context}` : '',
          options.prompt ? `User request:\n${options.prompt}` : `Task: ${options.action}`,
        ].filter(Boolean).join('\n\n');
        const stream = await ai.models.generateContentStream({
          model: 'gemini-flash-latest',
          contents: instruction,
        });
        let accumulated = '';
        for await (const chunk of stream) {
          if (signal.aborted) return;
          const text = chunk.text || '';
          accumulated += text;
          options.onChunk(text, accumulated);
        }
        options.onDone?.(accumulated);
        return;
      }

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
        throw new Error(friendlyAiError(errMsg));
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
