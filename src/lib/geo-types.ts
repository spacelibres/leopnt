export type IpLocation = {
  ip: string | null;
  latitude: number;
  longitude: number;
  city: string;
  region: string;
  country: string;
  countryCode: string;
  timezone: string | null;
  source: 'client-ip' | 'server-ip';
};
