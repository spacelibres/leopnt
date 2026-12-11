import {existsSync} from 'node:fs';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {parseArgs} from 'node:util';
import {startCatalogAutoSync} from '../src/lib/catalog.ts';
import {apiMiddleware} from './api.ts';
import {serveClient} from './static.ts';

// Keep shell/systemd settings ahead of local production overrides.
for (const file of ['.env.production.local', '.env.local', '.env.production', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const serve = serveClient('dist/client');
const server = createServer((req, res) => apiMiddleware(req, res, () => serve(req, res)));
const {values} = parseArgs({options: {
  hostname: {type: 'string', short: 'H'},
  port: {type: 'string', short: 'p'},
}});
const host = values.hostname ?? process.env.HOST ?? '0.0.0.0';
const port = Number(values.port ?? process.env.PORT ?? 3000);
server.listen(port, host, () => {
  startCatalogAutoSync();
  console.info(`LEOPNT listening at http://${host}:${(server.address() as AddressInfo).port}`);
});
