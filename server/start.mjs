import { fileURLToPath } from 'node:url';
import { access } from 'node:fs/promises';
import { listenPress } from './app.mjs';

const port = Number(process.env.PRESS_PORT ?? 4178);
const archiveFile = fileURLToPath(new URL('../.runtime/proofs.json', import.meta.url));
await access(new URL('../dist/workspace/client.mjs', import.meta.url));
const press = await listenPress({ port, archiveFile });
console.log(`ResourcePriorityPress  ${press.url}`);

const stop = async () => {
  await press.close();
};
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
