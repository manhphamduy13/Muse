import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

await build({
  entryPoints: [
    path.join(projectDir, 'electron', 'main.ts'),
    path.join(projectDir, 'electron', 'preload.ts'),
  ],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outdir: path.join(projectDir, 'electron-dist'),
  outExtension: { '.js': '.cjs' },
  packages: 'external',
  external: ['electron', '@google/genai'],
});

console.log('Electron main and preload compiled.');
