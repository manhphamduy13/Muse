const MAX_FILE_BYTES = 500 * 1024 * 1024;

function inferMimeType(file: File) {
  if (file.type) return file.type;
  const extension = file.name.split('.').pop()?.toLowerCase();
  const types: Record<string, string> = {
    pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv',
    json: 'application/json', html: 'text/html', doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };
  return types[extension || ''] || 'application/octet-stream';
}

const wait = (milliseconds: number) => new Promise(resolve => window.setTimeout(resolve, milliseconds));

export async function convertFileToNote(file: File, apiKey: string) {
  if (!apiKey.trim()) throw new Error('Add your Gemini API key in Settings first.');
  if (file.size > MAX_FILE_BYTES) throw new Error('File is too large. Please choose a file up to 500 MB.');

  const { createPartFromUri, GoogleGenAI } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const mimeType = inferMimeType(file);
  let uploaded = await ai.files.upload({ file, config: { mimeType, displayName: file.name } });
  try {
    for (let attempt = 0; uploaded.state === 'PROCESSING' && attempt < 120; attempt += 1) {
      await wait(1500);
      if (!uploaded.name) break;
      uploaded = await ai.files.get({ name: uploaded.name });
    }
    if (uploaded.state === 'FAILED') throw new Error(uploaded.error?.message || 'Gemini could not process this file.');
    if (!uploaded.uri) throw new Error('The uploaded file is not ready for AI processing.');

    const response = await ai.models.generateContent({
      model: 'gemini-flash-latest',
      contents: [{
        role: 'user',
        parts: [
          { text: 'Turn this file into a polished, accurate knowledge note. Use Markdown with a clear title, short summary, useful headings, bullets, key facts, and action items when relevant. Do not invent information. Return only the note content.' },
          createPartFromUri(uploaded.uri, uploaded.mimeType || mimeType),
        ],
      }],
    });
    const markdown = response.text?.trim();
    if (!markdown) throw new Error('AI did not return any note content.');
    return markdown;
  } finally {
    if (uploaded.name) void ai.files.delete({ name: uploaded.name }).catch(() => undefined);
  }
}
