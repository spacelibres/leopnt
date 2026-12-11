import {readFileSync} from 'node:fs';
import type {IncomingMessage, ServerResponse} from 'node:http';
import path from 'node:path';
import sirv from 'sirv';
import {renderPage} from './pages.ts';

export function serveClient(directory: string) {
  const index = readFileSync(path.join(directory, 'index.html'), 'utf8');
  const serveFile = sirv(directory, {
    etag: true,
    extensions: [],
    setHeaders(res, pathname) {
      res.setHeader('Cache-Control', pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
  return (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, {Allow: 'GET, HEAD'}).end();
      return;
    }
    const pathname = (req.url ?? '/').split('?')[0];
    if (path.extname(pathname) && pathname !== '/index.html') {
      serveFile(req, res, () => { res.writeHead(404).end(); });
      return;
    }
    const page = renderPage(index, pathname === '/index.html' ? '/' : pathname);
    res.writeHead(page.status, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache'});
    res.end(req.method === 'HEAD' ? undefined : page.html);
  };
}
