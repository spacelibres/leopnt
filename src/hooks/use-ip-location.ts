'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import type {IpLocation} from '@/lib/geo-types';

type GeoResponse = {location?: IpLocation; error?: string};

const CACHE_MS = 30 * 60000;
let cached: {at: number; value: IpLocation} | null = null;
let inFlight: Promise<IpLocation> | null = null;

function loadLocation(force = false): Promise<IpLocation> {
  if (!force && cached && Date.now() - cached.at < CACHE_MS) return Promise.resolve(cached.value);
  if (inFlight) return inFlight;
  inFlight = fetch('/api/geo', {cache: 'no-store'})
    .then(async response => {
      const data = await response.json() as GeoResponse;
      if (!response.ok || !data.location) throw new Error(data.error || 'IP 定位失败');
      cached = {at: Date.now(), value: data.location};
      return data.location;
    })
    .finally(() => {inFlight = null;});
  return inFlight;
}

export function useIpLocation() {
  const [location, setLocation] = useState<IpLocation | null>(cached?.value ?? null);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState('');
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    if (cached && Date.now() - cached.at < CACHE_MS) {
      setLocation(cached.value);
      setLoading(false);
      return () => {active.current = false;};
    }
    setLoading(true);
    setError('');
    loadLocation().then(value => {
      if (active.current) {
        setLocation(value);
        setLoading(false);
      }
    }).catch(reason => {
      if (active.current) {
        setError(reason instanceof Error ? reason.message : 'IP 定位失败');
        setLoading(false);
      }
    });
    return () => {active.current = false;};
  }, []);

  const refresh = useCallback(() => {
    setLoading(true);
    setError('');
    loadLocation(true).then(value => {
      if (active.current) {
        setLocation(value);
        setLoading(false);
      }
    }).catch(reason => {
      if (active.current) {
        setError(reason instanceof Error ? reason.message : 'IP 定位失败');
        setLoading(false);
      }
    });
  }, []);

  return {location, loading, error, refresh};
}
