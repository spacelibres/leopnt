import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GET} from '../server/api/opportunities';
import {GET as oldCatalog} from '../server/api/legacy-constellations';
import {GET as oldOpportunities} from '../server/api/legacy-opportunities';
import {toCsv} from '../src/lib/export';
import {GET as catalog} from '../server/api/catalog';
import {MockAgent,getGlobalDispatcher,setGlobalDispatcher} from 'undici';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {once} from 'node:events';
import type {AddressInfo} from 'node:net';
import {apiMiddleware} from '../server/api';

test('HTTP 路由区分 API、页面，并保留状态码与缓存控制', async t => {
  const server = createServer((req, res) => {
    apiMiddleware(req, res, () => { res.writeHead(200).end('SPA'); });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const health = await fetch(`${origin}/api/health?check=1`);
  assert.equal(health.headers.get('cache-control'), 'no-store');
  assert.equal((await health.json()).status, 'ok');
  assert.equal((await fetch(`${origin}/api/health`, {method: 'POST'})).status, 405);
  assert.equal((await fetch(`${origin}/api/missing`)).status, 404);
  assert.equal((await fetch(`${origin}/api/demo/opportunities`)).status, 410);
  assert.equal(await (await fetch(`${origin}/guide`)).text(), 'SPA');
  assert.match(await (await fetch(`${origin}/sitemap.xml`)).text(), /<loc>https:\/\/leopnt.net\/atlas<\/loc>/);
});
test('旧演示 API 已停用，不能再输出合成卫星',()=>{assert.equal(oldCatalog().status,410);assert.equal(oldOpportunities().status,410);});
test('Starlink API 拒绝其他星座和非法参数，且不访问网络',async()=>{
  for(const q of ['constellation=OneWeb','lat=91','lat=','frequencyGHz=0','minutes=1441','start=not-a-date','start=2026-11-25T00:00:00','stepSeconds=0']){
    const params = new URLSearchParams(q);
    if (!params.has('lat')) params.set('lat', '31');
    params.set('lon', '121');
    const response=await GET(new Request(`http://localhost/api/starlink/opportunities?${params}`));assert.equal(response.status,400,q);
  }
});
test('CSV 为中文 Excel 提供 BOM 并转义引号',()=>{const csv=toCsv([{name:'a,"b',value:2}],['name','value'],['名称','数值']);assert.ok(csv.startsWith('\uFEFF名称,数值'));assert.ok(csv.includes('"a,""b"'));});
test('页面请求只读本地目录，不会在请求中触发下载',async(t)=>{
  const previous=getGlobalDispatcher(),network=new MockAgent();network.disableNetConnect();setGlobalDispatcher(network);
  t.after(async()=>{setGlobalDispatcher(previous);await network.close();});
  t.mock.method(Date,'now',()=>Date.parse('2030-01-01T00:00:00Z'));
  const attempt=()=>readFile('.cache/starlink/attempt.json','utf8').catch(()=>'');
  const before=await attempt();
  const response=await catalog(),data=await response.json();
  assert.equal(response.status,200);assert.equal(data.updateMode,'automatic');assert.equal(data.refreshIntervalSeconds,7200);assert.ok(data.records.length>1000);
  assert.equal(await attempt(),before);
});
