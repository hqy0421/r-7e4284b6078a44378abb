import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Archive } from '../press/archive.mjs';
import { sendError } from './http.mjs';
import { route } from './router.mjs';
import { Runs } from './runs.mjs';

const build = fileURLToPath(new URL('../dist', import.meta.url));

export function createPress({ archiveFile, onError = console.error } = {}) {
  const runs = new Runs();
  const archive = new Archive(archiveFile);
  const services = { runs, archive, dist: build };
  const server = createServer((request, response) => {
    route(request, response, services).catch(error => sendError(response, error, onError));
  });
  server.keepAliveTimeout = 2000;
  server.requestTimeout = 12000;
  return { server, runs, archive };
}

export async function listenPress(options = {}) {
  const { port = 0, ...settings } = options;
  const press = createPress(settings);
  await new Promise((resolve, reject) => {
    press.server.once('error', reject);
    press.server.listen(port, '127.0.0.1', () => {
      press.server.off('error', reject);
      resolve();
    });
  });
  const address = press.server.address();
  return {
    ...press,
    url: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve, reject) => {
      press.server.close(error => error ? reject(error) : resolve());
      press.server.closeAllConnections();
    })
  };
}
