const DEFAULT_VZ_HTTP = 'http://localhost:4000';
const DEFAULT_BZ_HTTP = 'http://localhost:4001';

function toWsUrl(httpUrl: string): string {
  if (httpUrl.startsWith('https://')) return httpUrl.replace(/^https:\/\//, 'wss://');
  if (httpUrl.startsWith('http://')) return httpUrl.replace(/^http:\/\//, 'ws://');
  return httpUrl;
}

export const VZ_API_URL: string = import.meta.env.VITE_VZ_API_URL || DEFAULT_VZ_HTTP;
export const VZ_WS_URL: string = import.meta.env.VITE_VZ_WS_URL || toWsUrl(VZ_API_URL);

export const BZ_API_URL: string = import.meta.env.VITE_BZ_API_URL || DEFAULT_BZ_HTTP;
export const BZ_WS_URL: string = import.meta.env.VITE_BZ_WS_URL || toWsUrl(BZ_API_URL);
