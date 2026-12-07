import type {NextConfig} from 'next';
import packageInfo from './package.json';

const config:NextConfig={
  poweredByHeader:false,
  env:{NEXT_PUBLIC_APP_VERSION:packageInfo.version},
  experimental:{cpus:2},
};
export default config;
