import type {IncomingMessage, ServerResponse} from 'node:http';
import {GET as health} from './api/health.ts';
import {GET as research} from './api/research.ts';
import {GET as geo} from './api/geo.ts';
import {GET as catalog} from './api/catalog.ts';
import {GET as opportunities} from './api/opportunities.ts';
import {GET as legacyConstellations} from './api/legacy-constellations.ts';
import {GET as legacyOpportunities} from './api/legacy-opportunities.ts';
import {pageInfo, SITE_URL} from '../src/lib/site.ts';

const endpoints = new Map<string, (request: Request) => Response | Promise<Response>>([
  ['/api/health', health],
  ['/api/research', research],
  ['/api/geo', geo],
  ['/api/starlink/catalog', catalog],
  ['/api/starlink/opportunities', opportunities],
  ['/api/demo/constellations', legacyConstellations],
  ['/api/demo/opportunities', legacyOpportunities],
  ['/robots.txt', () => new Response(
    `User-agent: *\nAllow: /\nDisallow: /api/\n\nHost: ${SITE_URL}\nSitemap: ${SITE_URL}/sitemap.xml\n`,
    {headers: {'Content-Type': 'text/plain; charset=utf-8'}},
  )],
  ['/sitemap.xml', () => {
    const entries = pageInfo.map(({path}) => `  <url><loc>${SITE_URL}${path === '/' ? '' : path}</loc></url>`);
    return new Response(
      ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...entries, '</urlset>'].join('\n'),
      {headers: {'Content-Type': 'application/xml; charset=utf-8'}},
    );
  }],
]);

export async function apiMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const url = URL.parse(req.url ?? '/', SITE_URL);
  if (!url) {
    res.writeHead(400).end();
    return;
  }
  const path = url.pathname.replace(/\/$/, '');
  const handle = endpoints.get(path);
  if (!handle) {
    if (path === '/api' || path.startsWith('/api/')) {
      res.writeHead(404, {'Content-Type': 'application/json'}).end('{"error":"API not found"}');
      return;
    }
    return next();
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {Allow: 'GET, HEAD, OPTIONS'}).end();
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, {Allow: 'GET, HEAD, OPTIONS'}).end();
    return;
  }
  try {
    const headers = new Headers();
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      headers.append(req.rawHeaders[i], req.rawHeaders[i + 1]);
    }
    const response = await handle(new Request(url, {headers, method: req.method}));
    const body = req.method === 'HEAD' ? undefined : Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(body);
  } catch (error) {
    console.error('[api]', error);
    res.writeHead(500, {'Content-Type': 'application/json'}).end('{"error":"Internal server error"}');
  }
}
