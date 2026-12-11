import {pageInfo, pageTitle, SITE_URL} from '../src/lib/site.ts';

export function renderPage(html: string, pathname: string) {
  const path = pathname.replace(/\/+$/, '') || '/';
  const page = pageInfo.find(page => page.path === path);
  if (!page) {
    const missing = html.replace(/<title>[^<]*<\/title>/i, `<title>${pageTitle(path)}</title>`)
      .replace('</head>', '<meta name="robots" content="noindex"></head>');
    return {status: 404, html: missing};
  }
  const title = pageTitle(path);
  const canonical = new URL(path, SITE_URL).href;
  return {
    status: 200,
    html: html.replace(/<title>[^<]*<\/title>/i, `<title>${title}</title>`)
      .replace(/(<link\s+rel="canonical"\s+href=")[^"]*/i, `$1${canonical}`)
      .replace(/(<meta\s+property="og:title"\s+content=")[^"]*/i, `$1${title}`)
      .replace(/(<meta\s+property="og:url"\s+content=")[^"]*/i, `$1${canonical}`),
  };
}
