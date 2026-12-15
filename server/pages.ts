import {pageDescription, pageInfo, pageTitle, SITE_URL} from '../src/lib/site.ts';

const escapeAttribute = (value: string) => value
  .replace(/&/g, '&amp;')
  .replace(/"/g, '&quot;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

function applyMetadata(html: string, title: string, description: string, canonical: string) {
  return html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttribute(title)}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*/i, `$1${escapeAttribute(description)}`)
    .replace(/(<meta\s+property="og:description"\s+content=")[^"]*/i, `$1${escapeAttribute(description)}`)
    .replace(/(<link\s+rel="canonical"\s+href=")[^"]*/i, `$1${escapeAttribute(canonical)}`)
    .replace(/(<meta\s+property="og:title"\s+content=")[^"]*/i, `$1${escapeAttribute(title)}`)
    .replace(/(<meta\s+property="og:url"\s+content=")[^"]*/i, `$1${escapeAttribute(canonical)}`);
}

export function renderPage(html: string, pathname: string) {
  const path = pathname.replace(/\/+$/, '') || '/';
  const page = pageInfo.find(page => page.path === path);
  if (!page) {
    const missing = applyMetadata(html, pageTitle(path), pageDescription(path), SITE_URL)
      .replace('</head>', '<meta name="robots" content="noindex"></head>');
    return {status: 404, html: missing};
  }
  return {
    status: 200,
    html: applyMetadata(html, pageTitle(path), pageDescription(path), new URL(path, SITE_URL).href),
  };
}
