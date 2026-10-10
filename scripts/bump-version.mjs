import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const packagePath = resolve(root, 'package.json');
const lockPath = resolve(root, 'package-lock.json');
const packageJson = JSON.parse(await readFile(packagePath, 'utf8'));
const match = String(packageJson.version).match(/^(\d+)\.(\d+)\.(\d+)$/);

if (!match) throw new Error(`Cannot automatically bump invalid version: ${packageJson.version}`);

const nextVersion = `${match[1]}.${match[2]}.${Number(match[3]) + 1}`;
packageJson.version = nextVersion;
await writeFile(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`, 'utf8');

const lockJson = JSON.parse(await readFile(lockPath, 'utf8'));
lockJson.version = nextVersion;
if (lockJson.packages?.['']) lockJson.packages[''].version = nextVersion;
await writeFile(lockPath, `${JSON.stringify(lockJson, null, 2)}\n`, 'utf8');

console.log(`Automatically bumped Muse to ${nextVersion}`);
