import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderPage} from '../server/pages';
import {pageDescription, pageTitle} from '../src/lib/site';

const template = readFileSync('index.html', 'utf8');

test('服务端页面注入路由标题、描述与 canonical', () => {
  const page = renderPage(template, '/technology');
  assert.equal(page.status, 200);
  assert.ok(page.html.includes(`<title>${pageTitle('/technology')}</title>`));
  assert.ok(page.html.includes(pageDescription('/technology')));
  assert.ok(page.html.includes('href="https://leopnt.net/technology"'));
  assert.ok(page.html.includes('content="https://leopnt.net/technology"'));
  assert.ok(!page.html.includes('name="robots"'));
});

test('服务端页面规范化尾斜杠并拒绝未知路径', () => {
  const trailing = renderPage(template, '/atlas/');
  assert.equal(trailing.status, 200);
  assert.ok(trailing.html.includes(`<title>${pageTitle('/atlas')}</title>`));

  const missing = renderPage(template, '/missing');
  assert.equal(missing.status, 404);
  assert.ok(missing.html.includes('name="robots" content="noindex"'));
  assert.ok(missing.html.includes(`<title>${pageTitle('/missing')}</title>`));
});
test('研究频道直达具有独立标题和规范地址', () => {
  const page = renderPage(template, '/research');
  assert.equal(page.status, 200);
  assert.ok(page.html.includes('<title>低轨导航研究与报道 | LEOPNT</title>'));
  assert.ok(page.html.includes('href="https://leopnt.net/research"'));
  assert.ok(!page.html.includes('name="robots"'));
});
