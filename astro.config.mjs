// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import rehypeBase from './src/lib/rehype-base.mjs';

// Im GitHub-Workflow setzt actions/configure-pages diese Werte automatisch:
// unter github.io ist BASE_PATH "/foerderverein-nenndorf", mit eigener Domain leer.
const site = process.env.SITE_URL || 'https://foerderverein-nenndorf.de';
const base = process.env.BASE_PATH || '/';
const to = (path) => base.replace(/\/$/, '') + path;

export default defineConfig({
  site,
  base,
  trailingSlash: 'ignore',
  // Bilder (auch in Markdown) in mehreren Größen ausliefern, max. Textspaltenbreite
  image: {
    layout: 'constrained',
    responsiveStyles: true,
  },
  integrations: [
    // Weiterleitungsseiten alter Termin-Adressen (/event/<slug>/) nicht in die Sitemap
    sitemap({ filter: (page) => !/\/event\/[^/]+\/$/.test(new URL(page).pathname) }),
  ],
  markdown: {
    rehypePlugins: [[rehypeBase, { base }]],
  },
  // Alte WordPress-Adressen weiterleiten, damit Links und Suchtreffer funktionieren.
  redirects: {
    '/events/list': to('/events/'),
    '/events/month': to('/events/'),
    '/category/allgemein': to('/archiv/'),
    '/category/veranstaltungsberichte': to('/archiv/'),
    '/feed': to('/rss.xml'),
  },
});
