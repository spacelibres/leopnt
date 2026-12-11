import {fetch, ProxyAgent} from 'undici';
import type {IpLocation} from './geo-types.ts';

const CACHE_MS = 6 * 3600000;
const cache = new Map<string, {at: number; value: IpLocation}>();
const LOOKUP_TIMEOUT_MS = 6000;

/** Normalize an X-Forwarded-For value or a bracketed IPv6 address. */
export function normalizeIp(value: string | null | undefined) {
  if (!value) return null;
  let candidate = value.split(',')[0].trim();
  if (!candidate) return null;
  if (candidate.startsWith('[')) {
    const end = candidate.indexOf(']');
    if (end > 0) candidate = candidate.slice(1, end);
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(candidate)) {
    candidate = candidate.slice(0, candidate.lastIndexOf(':'));
  }
  if (candidate.startsWith('::ffff:')) candidate = candidate.slice(7);
  return candidate || null;
}

export function isPrivateIp(ip: string) {
  if (ip.includes(':')) {
    const value = ip.toLowerCase();
    if (value === '::' || value === '::1') return true;
    if (/^f[cd][0-9a-f]{2}:/.test(value)) return true;
    if (/^fe[89ab][0-9a-f]:/.test(value)) return true;
    return false;
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  return a >= 224;
}

export function clientIpFromHeaders(headers: Headers) {
  for (const key of ['cf-connecting-ip', 'true-client-ip', 'x-real-ip', 'x-forwarded-for']) {
    const ip = normalizeIp(headers.get(key));
    if (ip) return ip;
  }
  return null;
}

function dispatcher() {
  const proxy = process.env.GEO_HTTP_PROXY || process.env.STARLINK_HTTP_PROXY;
  return proxy ? new ProxyAgent(proxy) : undefined;
}

async function getJson(url: string) {
  const agent = dispatcher();
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      headers: {'User-Agent': 'leopnt/0.1.18 (IP geolocation)', Accept: 'application/json'},
      ...(agent ? {dispatcher: agent} : {}),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json() as Record<string, unknown>;
  } finally {
    await agent?.close();
  }
}

function locationFromIpWho(data: Record<string, unknown>, target: string | null): IpLocation | null {
  if (data.success === false) return null;
  const latitude = Number(data.latitude);
  const longitude = Number(data.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
  const timezone = data.timezone && typeof data.timezone === 'object'
    ? String((data.timezone as Record<string, unknown>).id ?? '')
    : '';
  return {
    ip: String(data.ip ?? target ?? '') || null,
    latitude,
    longitude,
    city: String(data.city ?? ''),
    region: String(data.region ?? ''),
    country: String(data.country ?? ''),
    countryCode: String(data.country_code ?? ''),
    timezone: timezone || null,
    source: target ? 'client-ip' : 'server-ip',
  };
}

function locationFromIpApiCo(data: Record<string, unknown>, target: string | null): IpLocation | null {
  if (data.error) return null;
  const latitude = Number(data.latitude);
  const longitude = Number(data.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
  return {
    ip: String(data.ip ?? target ?? '') || null,
    latitude,
    longitude,
    city: String(data.city ?? ''),
    region: String(data.region ?? ''),
    country: String(data.country_name ?? data.country ?? ''),
    countryCode: String(data.country_code ?? data.country ?? ''),
    timezone: data.timezone ? String(data.timezone) : null,
    source: target ? 'client-ip' : 'server-ip',
  };
}

/**
 * Resolve a public client IP. Requests from loopback/private networks use the
 * server's own public address so local development still has a useful station.
 */
export async function locateClient(ip: string | null): Promise<IpLocation | null> {
  const target = ip && !isPrivateIp(ip) ? ip : null;
  const key = target ?? 'server';
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const encoded = target ? encodeURIComponent(target) : '';
  const services: Array<[string, (data: Record<string, unknown>, target: string | null) => IpLocation | null]> = [
    [`https://ipwho.is/${encoded}`, locationFromIpWho],
    [target ? `https://ipapi.co/${encoded}/json/` : 'https://ipapi.co/json/', locationFromIpApiCo],
  ];
  for (const [url, parse] of services) {
    try {
      const value = parse(await getJson(url), target);
      if (!value) continue;
      if (cache.size >= 500) cache.delete(cache.keys().next().value!);
      cache.set(key, {at: Date.now(), value});
      return value;
    } catch {
      // Try the next provider. Callers receive a clear error if all fail.
    }
  }
  return null;
}
