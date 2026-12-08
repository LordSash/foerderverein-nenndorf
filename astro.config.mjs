// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://foerderverein-nenndorf.de',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  // Alte WordPress-Adressen weiterleiten, damit Links und Suchtreffer funktionieren.
  redirects: {
    '/events/list': '/events/',
    '/events/month': '/events/',
    '/category/allgemein': '/archiv/',
    '/category/veranstaltungsberichte': '/archiv/',
    '/feed': '/rss.xml',
  },
});
