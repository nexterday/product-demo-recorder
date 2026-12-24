// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

// Demo app in three versions: 1 original, 2 redesigned, 3 with the main button removed.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

export async function serve(version = 1, port = 0) {
  const html = (await readFile(new URL('./app.html', import.meta.url), 'utf8')).replace('{{VERSION}}', version);
  const server = createServer((_request, response) => response.setHeader('content-type', 'text/html').end(html));
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  for (const version of [1, 2, 3]) console.log(`version ${version}: ${(await serve(version, 4170 + version)).url}`);
}
