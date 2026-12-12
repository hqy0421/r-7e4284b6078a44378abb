import { cp, mkdir, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const production = ['delivery', 'layout', 'press', 'profiles', 'server', 'tracing', 'workspace'];
const client = new Set(['layout', 'press', 'profiles', 'tracing', 'workspace']);
const buildDir = new URL('../dist/', import.meta.url);
await mkdir(buildDir, { recursive: true });
let files = 0;
for (const directory of production) {
  const origin = new URL(`../${directory}/`, import.meta.url);
  for (const entry of await readdir(origin)) {
    const source = new URL(entry, origin);
    if (entry.endsWith('.mjs')) {
      const check = spawnSync(process.execPath, ['--check', fileURLToPath(source)], { stdio: 'inherit' });
      if (check.error || check.status !== 0) {
        throw check.error ?? new Error(`无法构建 ${directory}/${entry}`);
      }
    }
    files++;
  }
  if (client.has(directory)) {
    await cp(origin, new URL(`${directory}/`, buildDir), { recursive: true });
  }
}
console.log(`ResourcePriorityPress · checked ${files} production files`);
