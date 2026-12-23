import path from 'node:path';
import type { NextConfig } from 'next';
import { REDIRECTS } from './src/addresses';

const root = path.resolve(__dirname, '../..');

/**
 * The public pages, at the root of the host the site shares with the editor (`/app`) and the API (`/api`). Every page is
 * built once and calls nothing, so there is no rewrite to either of them here: nginx sends each path to its own server, and
 * on a laptop `scripts/local-router.mjs` does.
 */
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
  redirects: () => Promise.resolve(REDIRECTS),
};

export default nextConfig;
