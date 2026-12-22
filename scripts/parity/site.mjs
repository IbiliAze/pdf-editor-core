#!/usr/bin/env node
// What a search engine and a reader without JavaScript get (PLAN-megalife-structure.md, phase 0): for every public
// address its status, title, description, canonical, social tags, structured data, headings, words and links.
// The rebuilt site must say the same; compare-json.mjs is the check.
//
//   node scripts/parity/site.mjs --base http://localhost:5290 --out .data/baseline/site.json

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith('--') ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []),
);
if (!args.base || !args.out) {
  console.error('usage: site.mjs --base URL --out FILE');
  process.exit(2);
}
const PAGES = ['/', '/edit-pdf-text', '/fill-pdf-form', '/sign-pdf', '/redact-pdf', '/merge-pdf', '/privacy', '/terms', '/cookies'];
const FILES = ['/sitemap.xml', '/robots.txt', '/og-image.png', '/eight-mile-pdf-logo.png', '/eight-mile-pdf-favicon.png', '/privacy.html', '/redact-pdf.html'];
const text = (html) => html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/g, ' ').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const all = (html, pattern) => [...html.matchAll(pattern)].map((m) => text(m[1]));
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, k, v]) => [k.toLowerCase(), text(v)]));

const pages = Object.fromEntries(await Promise.all(PAGES.map(async (path) => {
  const response = await fetch(args.base + path, { redirect: 'manual' });
  const html = await response.text();
  const metas = [...html.matchAll(/<meta\s[^>]*>/g)].map(([tag]) => attributes(tag)).filter((m) => m.content && (m.name || m.property) && m.name !== 'viewport' && m.name !== 'next-size-adjust');
  const body = html.slice(html.indexOf('<body'));
  return [path, {
    status: response.status,
    title: all(html, /<title[^>]*>([\s\S]*?)<\/title>/g),
    canonical: [...html.matchAll(/<link\s[^>]*>/g)].map(([tag]) => attributes(tag)).filter((l) => l.rel === 'canonical').map((l) => l.href),
    metas: Object.fromEntries(metas.map((m) => [m.name ?? m.property, m.content]).sort(([a], [b]) => (a < b ? -1 : 1))),
    structured: [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])),
    headings: [...body.matchAll(/<(h[1-3])[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => `${m[1]} ${text(m[2])}`),
    questions: all(body, /<summary[^>]*>([\s\S]*?)<\/summary>/g),
    links: [...new Set([...body.matchAll(/<a\s[^>]*>/g)].map(([tag]) => attributes(tag).href))].sort(),
    words: text(body),
  }];
})));
const files = Object.fromEntries(await Promise.all(FILES.map(async (path) => {
  const response = await fetch(args.base + path, { redirect: 'manual' });
  const bytes = Buffer.from(await response.arrayBuffer());
  const readable = /\.(xml|txt)$/.test(path);
  return [path, { status: response.status, location: response.headers.get('location'), type: response.headers.get('content-type')?.split(';')[0], ...(readable ? { text: bytes.toString() } : { sha256: createHash('sha256').update(bytes).digest('hex').slice(0, 16) }) }];
})));
mkdirSync(dirname(args.out), { recursive: true });
writeFileSync(args.out, `${JSON.stringify({ pages, files }, null, 2)}\n`);
console.log(`${Object.keys(pages).length} pages, ${Object.keys(files).length} files`);
