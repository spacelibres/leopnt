import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clientIpFromHeaders,isPrivateIp,normalizeIp} from '../src/lib/geo';

test('IP 头解析取首个地址并兼容 IPv6 方括号与 IPv4 映射',()=>{
  assert.equal(normalizeIp(' 8.8.8.8, 10.0.0.1 '),'8.8.8.8');
  assert.equal(normalizeIp('8.8.8.8:53000'),'8.8.8.8');
  assert.equal(normalizeIp('[2001:db8::1]:443'),'2001:db8::1');
  assert.equal(normalizeIp('::ffff:8.8.8.8'),'8.8.8.8');
  assert.equal(normalizeIp(''),null);
  assert.equal(clientIpFromHeaders(new Headers({'x-forwarded-for':'1.1.1.1, 10.0.0.1'})),'1.1.1.1');
  assert.equal(clientIpFromHeaders(new Headers({'x-real-ip':'192.168.1.2'})),'192.168.1.2');
});

test('私网与回环地址不会拿去做公网 IP 查询',()=>{
  for(const ip of ['127.0.0.1','10.2.3.4','172.16.0.1','192.168.1.1','169.254.1.1','100.64.0.1','::1','fc00::1','fe80::1'])
    assert.equal(isPrivateIp(ip),true,ip);
  for(const ip of ['8.8.8.8','1.1.1.1','2001:4860:4860::8888'])
    assert.equal(isPrivateIp(ip),false,ip);
});
