import tailwindcss from '@tailwindcss/vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, Plugin } from 'vite';
import dotenv from 'dotenv';
import fs from 'node:fs';

const packageJson = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

dotenv.config();

function aiApiPlugin(): Plugin {
  return {
    name: 'ai-api-proxy',
    configureServer(server) {
      server.middlewares.use('/api/ai/stream', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }

        let body = '';
        req.on('data', chunk => {
          body += chunk;
        });

        req.on('end', async () => {
          try {
            const data = JSON.parse(body || '{}');
            const { prompt, action, context, tone, language, customApiKey } = data;

            const apiKey = customApiKey || process.env.GEMINI_API_KEY;

            if (!apiKey) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'No Gemini API key available. Please configure GEMINI_API_KEY or supply a key in Settings.' }));
              return;
            }

            const { GoogleGenAI } = await import('@google/genai');
            const ai = new GoogleGenAI({ apiKey });

            let finalPrompt = '';
            let systemInstruction = 'You are Notion AI Copilot, a high-productivity writing assistant. Output direct, refined content matching the requested format. Do NOT wrap answers with greetings like "Sure! Here is..." or "Hope this helps". Provide just the requested text.';

            if (action === 'continue') {
              finalPrompt = `Context before cursor:\n"${context || ''}"\n\nContinue writing logically from this context.`;
            } else if (action === 'summarize') {
              finalPrompt = `Summarize the following text into key bullet points or a concise executive summary:\n\n"${context || prompt}"`;
            } else if (action === 'improve') {
              finalPrompt = `Improve the phrasing, clarity, and elegance of this text while preserving its core meaning:\n\n"${context || prompt}"`;
            } else if (action === 'fix_spelling') {
              finalPrompt = `Correct all grammar, spelling, and punctuation errors in the following text. Preserve original structure:\n\n"${context || prompt}"`;
            } else if (action === 'change_tone') {
              finalPrompt = `Rewrite the following text with a ${tone || 'professional'} tone:\n\n"${context || prompt}"`;
            } else if (action === 'brainstorm') {
              finalPrompt = `Brainstorm 6 creative, actionable ideas or angles for:\n\n"${prompt || context}"`;
            } else if (action === 'translate') {
              finalPrompt = `Translate the following text accurately into ${language || 'English'}:\n\n"${context || prompt}"`;
            } else {
              finalPrompt = prompt || context || 'Generate productive Notion block notes';
            }

            const stream = await ai.models.generateContentStream({
              model: 'gemini-flash-latest',
              contents: finalPrompt,
              config: {
                systemInstruction,
              },
            });

            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.setHeader('Transfer-Encoding', 'chunked');

            for await (const chunk of stream) {
              if (chunk.text) {
                res.write(chunk.text);
              }
            }

            res.end();
          } catch (err: any) {
            console.error('AI Stream Error:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message || 'Failed to stream response from AI' }));
          }
        });
      });
    },
  };
}

export default defineConfig(() => {
  return {
    base: './',
    define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
    plugins: [svelte(), tailwindcss(), aiApiPlugin()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('.', import.meta.url)),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
