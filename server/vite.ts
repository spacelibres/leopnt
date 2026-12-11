import {readFile} from 'node:fs/promises';
import {extname, resolve} from 'node:path';
import {loadEnv, type Plugin} from 'vite';
import {startCatalogAutoSync} from '../src/lib/catalog.ts';
import {pageInfo} from '../src/lib/site.ts';
import {apiMiddleware} from './api.ts';
import {renderPage} from './pages.ts';
import {serveClient} from './static.ts';

export function apiPlugin(): Plugin {
  const start = (mode: string, envDir: string | false) => {
    if (envDir) Object.assign(process.env, loadEnv(mode, envDir, ['STARLINK_', 'GEO_', 'LEOPNT_']));
    return startCatalogAutoSync();
  };
  return {
    name: 'leopnt-api',
    configureServer(server) {
      const stop = start(server.config.mode, server.config.envDir);
      server.httpServer?.once('close', stop);
      server.middlewares.use(apiMiddleware);
      // Vite has already served assets and rewritten unmatched navigation to index.html.
      return () => server.middlewares.use(async (req, res, next) => {
        const original = req.originalUrl ?? '/';
        const path = original.split('?')[0].replace(/\/+$/, '') || '/';
        if (req.url !== '/index.html' || path === '/index.html' || pageInfo.some(page => page.path === path)) return next();
        if (extname(path)) {
          res.writeHead(404).end();
          return;
        }
        try {
          const template = await readFile(resolve(server.config.root, 'index.html'), 'utf8');
          const html = await server.transformIndexHtml('/index.html', template, original);
          res.writeHead(404, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache'});
          res.end(req.method === 'HEAD' ? undefined : html);
        } catch (error) {
          next(error);
        }
      });
    },
    configurePreviewServer(server) {
      const stop = start(server.config.mode, server.config.envDir);
      server.httpServer.once('close', stop);
      const serve = serveClient(resolve(server.config.root, server.config.build.outDir));
      server.middlewares.use(apiMiddleware);
      server.middlewares.use(serve);
    },
    transformIndexHtml(html, context) {
      if (!context.server) return html;
      const path = (context.originalUrl ?? '/').split('?')[0];
      return renderPage(html, path === '/index.html' ? '/' : path).html;
    },
  };
}
