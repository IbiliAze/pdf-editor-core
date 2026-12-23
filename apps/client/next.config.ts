import path from 'node:path';
import type { NextConfig } from 'next';

const root = path.resolve(__dirname, '../..');

/**
 * Where the API listens, seen from this server; the browser never learns it. The browser calls its own origin only, so
 * the API needs no CORS: in production nginx sends `/api` to the API itself, and in development this rewrite does the
 * same.
 */
const apiUrl = process.env.API_URL ?? 'http://localhost:5011';

/**
 * The editor lives under `/app` on the one host it shares with the public site, which has `/`. Links, the router, the
 * icons and `/_next` take the prefix by themselves. The API's routes stay where they are, so every call to `/api` is a
 * path from the origin's root, never relative to the page.
 */
export const BASE_PATH = '/app';

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  // nginx compresses in production.
  compress: false,
  // No page shows a picture through Next, so the server that would make one in any size for anybody who asks is off. Its
  // cache as well, or each request that it refuses would still try to make a folder on a disk that is read only.
  images: { unoptimized: true, maximumDiskCacheSize: 0 },
  basePath: BASE_PATH,
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*`, basePath: false }];
  },
  // In development the origin's root has nothing else on it, so it opens the editor. In production nginx sends `/` to the
  // public site and this never runs.
  async redirects() {
    return [{ source: '/', destination: BASE_PATH, basePath: false, permanent: false }];
  },
};

export default nextConfig;
