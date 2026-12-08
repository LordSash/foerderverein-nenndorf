#!/usr/bin/env node
/**
 * Einmaliger Import der alten WordPress-Seite in Markdown.
 *
 *   npm run import:wp            # importiert alles, überschreibt vorhandene Dateien
 *   npm run import:wp -- --dry   # zeigt nur, was passieren würde
 *   npm run import:wp -- --only=events   # nur Termine (auch: posts, pages, assets)
 *
 * Holt Beiträge, Seiten und Termine (Plugin "The Events Calendar") über die
 * REST-API, wandelt das HTML in Markdown um und lädt Bilder und PDFs herunter.
 *
 *   Beiträge  -> src/content/posts/<slug>/index.md  (+ Bilder daneben)
 *   Termine   -> src/content/events/<JJJJ>/<MM>/<slug>/index.md (+ Bilder daneben)
 *   Seiten    -> src/content/pages/<slug>/index.md  (+ Bilder daneben)
 *   PDFs usw. -> public/dokumente/<datei>
 *
 * Blockt der Server die Downloads (Cloudflare), eine Kopie von wp-content/uploads
 * angeben:  WP_UPLOADS_DIR=./wp-uploads npm run import:wp
 * oder (nur mit Zustimmung des Seitenbetreibers) einen Browser-User-Agent setzen:
 *   WP_USER_AGENT="Mozilla/5.0 …" npm run import:wp
 */
import { mkdir, writeFile, access, copyFile } from 'node:fs/promises';
import path from 'node:path';
import TurndownService from 'turndown';

const BASE = process.env.WP_BASE ?? 'https://foerderverein-nenndorf.de';
const ROOT = path.resolve(import.meta.dirname, '..');
const DRY = process.argv.includes('--dry');
const UPLOADS_DIR = process.env.WP_UPLOADS_DIR ? path.resolve(process.env.WP_UPLOADS_DIR) : null;
// Optional: Cloudflare lässt Datei-Downloads nur für Browser durch. Mit Zustimmung des
// Seitenbetreibers kann für die Downloads ein Browser-User-Agent gesetzt werden.
const DOWNLOAD_HEADERS = process.env.WP_USER_AGENT
  ? {
      'user-agent': process.env.WP_USER_AGENT,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'accept-language': 'de-DE,de;q=0.9',
      referer: `${BASE}/`,
      'sec-fetch-dest': 'document',
      'sec-fetch-mode': 'navigate',
      'sec-fetch-site': 'same-origin',
    }
  : {};

const CONTENT = path.join(ROOT, 'src/content');
const DOCS_DIR = path.join(ROOT, 'public/dokumente');
const DOCS_URL = '/dokumente';

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|avif|svg)$/i;

// ---------------------------------------------------------------- helpers

const log = (...a) => console.log(...a);

async function getJson(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} – ${url}`);
  return { data: await res.json(), headers: res.headers };
}

/** Holt alle Seiten eines paginierten WP-Endpunkts. */
async function getAll(endpoint, params = {}) {
  const out = [];
  for (let page = 1; ; page++) {
    const qs = new URLSearchParams({ per_page: '100', page: String(page), ...params });
    const { data, headers } = await getJson(`${BASE}/wp-json/wp/v2/${endpoint}?${qs}`);
    out.push(...data);
    const total = Number(headers.get('x-wp-totalpages') ?? 1);
    if (page >= total) break;
  }
  return out;
}

async function getAllEvents() {
  const out = [];
  let url = `${BASE}/wp-json/tribe/events/v1/events?per_page=50&start_date=2000-01-01&end_date=2099-12-31`;
  while (url) {
    const { data } = await getJson(url);
    out.push(...(data.events ?? []));
    url = data.next_rest_url ?? null;
  }
  return out;
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', sbquo: '‚', laquo: '«', raquo: '»', euro: '€', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß' };
function decodeEntities(s = '') {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n] ?? m);
}

const stripTags = (s = '') => decodeEntities(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

/** Cloudflare "email protection" entschlüsseln. */
function decodeCfEmail(hex) {
  const key = parseInt(hex.slice(0, 2), 16);
  let s = '';
  for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return s;
}

function yamlValue(v) {
  if (v === null || v === undefined) return '""';
  if (typeof v === 'boolean' || typeof v === 'number') return String(v);
  return JSON.stringify(String(v)); // JSON-Strings sind gültiges YAML
}

function frontmatter(obj) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === '' || v === null) continue;
    if (typeof v === 'object' && !Array.isArray(v)) {
      lines.push(`${k}:`);
      for (const [k2, v2] of Object.entries(v)) if (v2) lines.push(`  ${k2}: ${yamlValue(v2)}`);
    } else if (Array.isArray(v)) {
      lines.push(`${k}: ${JSON.stringify(v)}`); // JSON-Array ist gültiges YAML
    } else {
      lines.push(`${k}: ${yamlValue(v)}`);
    }
  }
  lines.push('---', '');
  return lines.join('\n');
}

const exists = (p) => access(p).then(() => true, () => false);

async function download(url, dest) {
  if (DRY) return true;
  if (await exists(dest)) return true;
  // Optional: Uploads aus einer lokalen Kopie von wp-content/uploads übernehmen
  // (z. B. per FTP oder WordPress-Backup), falls der Server Downloads blockt.
  if (UPLOADS_DIR && url.includes('/wp-content/uploads/')) {
    const local = path.join(UPLOADS_DIR, decodeURIComponent(url.split('/wp-content/uploads/')[1].split('?')[0]));
    if (!(await exists(local))) return false;
    await mkdir(path.dirname(dest), { recursive: true });
    await copyFile(local, dest);
    return true;
  }
  const res = await fetch(url, { headers: DOWNLOAD_HEADERS });
  if (!res.ok) return false;
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  return true;
}

/** "-1024x683" bzw. "-scaled" aus WP-Dateinamen entfernen, um das Original zu bekommen. */
function originalCandidates(url) {
  const u = url.split('?')[0];
  const noSize = u.replace(/-\d+x\d+(\.[a-z0-9]+)$/i, '$1');
  return [...new Set([noSize, u])];
}

function absolutize(url) {
  let u = url;
  if (u.startsWith('//')) u = 'https:' + u;
  else if (u.startsWith('/')) u = BASE + u;
  return normalizeUrl(u);
}

/** http -> https, www weg, alter Installationspfad der Test-Instanz weg. */
function normalizeUrl(url) {
  const host = new URL(BASE).host;
  return url
    .replace(new RegExp(`^https?://(www\\.)?${host.replace(/\./g, '\\.')}`), BASE)
    .replace(/\/2024-10-02-wordpress\/wordpress\//, '/');
}

const isUpload = (url) => /\/wp-content\/uploads\//.test(url);

// Alle Bilder pro Bundle merken, damit Dateinamen eindeutig bleiben.
async function localizeImage(url, bundleDir) {
  const abs = absolutize(url);
  for (const candidate of originalCandidates(abs)) {
    let name = decodeURIComponent(path.basename(candidate)).replace(/-scaled(\.[a-z0-9]+)$/i, '$1');
    name = name.replace(/[^\w.\-]+/g, '-');
    if (await download(candidate, path.join(bundleDir, name))) return `./${name}`;
  }
  log(`   ! Bild nicht ladbar: ${abs}`);
  return abs;
}

async function localizeDoc(url) {
  const abs = absolutize(url.split('#')[0]);
  const name = decodeURIComponent(path.basename(abs.split('?')[0])).replace(/[^\w.\-]+/g, '-');
  if (await download(abs, path.join(DOCS_DIR, name))) return `${DOCS_URL}/${name}`;
  log(`   ! Datei nicht ladbar: ${abs}`);
  return abs;
}

// ---------------------------------------------------------------- HTML -> Markdown

const td = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  emDelimiter: '_',
  codeBlockStyle: 'fenced',
});
td.remove(['script', 'style', 'noscript', 'iframe']);
// Bildunterschriften als kursiver Absatz unter dem Bild
td.addRule('figcaption', {
  filter: 'figcaption',
  replacement: (content) => (content.trim() ? `\n\n_${content.trim()}_\n\n` : ''),
});

async function htmlToMarkdown(html, bundleDir) {
  let h = html ?? '';

  // WP-Blockkommentare und leere Absätze raus
  h = h.replace(/<!--[\s\S]*?-->/g, '').replace(/<p>(\s|&nbsp;)*<\/p>/g, '');

  // Cloudflare-E-Mail-Schutz auflösen
  h = h.replace(/<a[^>]*href="[^"]*\/cdn-cgi\/l\/email-protection#([0-9a-f]+)"[^>]*>[\s\S]*?<\/a>/gi, (_, hex) => {
    const mail = decodeCfEmail(hex);
    return `<a href="mailto:${mail}">${mail}</a>`;
  });
  h = h.replace(/<span[^>]*data-cfemail="([0-9a-f]+)"[^>]*>[\s\S]*?<\/span>/gi, (_, hex) => decodeCfEmail(hex));

  // Bilder: größte Variante aus srcset nehmen, lokal speichern
  const imgJobs = [];
  h = h.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = tag.match(/\ssrc="([^"]+)"/i)?.[1];
    const alt = decodeEntities(tag.match(/\salt="([^"]*)"/i)?.[1] ?? '');
    if (!src) return '';
    const token = `@@IMG${imgJobs.length}@@`;
    imgJobs.push({ src, alt, token });
    return `<img src="${token}" alt="${alt.replace(/"/g, '&quot;')}">`;
  });
  for (const job of imgJobs) {
    const local = isUpload(job.src) ? await localizeImage(job.src, bundleDir) : job.src;
    h = h.replace(job.token, local);
  }

  // Links: Uploads (Bilder/PDF) lokalisieren, interne Links relativ machen
  const linkJobs = [];
  h = h.replace(/href="([^"]+)"/gi, (m, href) => {
    const token = `@@HREF${linkJobs.length}@@`;
    linkJobs.push({ href: decodeEntities(href), token });
    return `href="${token}"`;
  });
  for (const job of linkJobs) {
    let href = normalizeUrl(job.href);
    if (isUpload(href)) {
      href = IMAGE_EXT.test(href.split('?')[0]) ? await localizeImage(href, bundleDir) : await localizeDoc(href);
    } else if (href.startsWith(BASE)) {
      href = href.slice(BASE.length) || '/';
    }
    h = h.replace(job.token, href);
  }

  let md = td.turndown(h);
  // Bild, das auf sich selbst verlinkt -> nur Bild
  md = md.replace(/^(\s*)-   /gm, '$1- ');
  md = md.replace(/\[!\[([^\]]*)\]\(([^)]+)\)\]\(\2\)/g, '![$1]($2)');
  return md.replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// ---------------------------------------------------------------- Import

async function writeBundle(collection, relDir, fm, body) {
  const dir = path.join(CONTENT, collection, relDir);
  const file = path.join(dir, 'index.md');
  if (DRY) return log(`   (dry) ${path.relative(ROOT, file)}`);
  await mkdir(dir, { recursive: true });
  await writeFile(file, frontmatter(fm) + body);
  log(`   ✓ ${path.relative(ROOT, file)}`);
}

async function featuredImage(mediaId, bundleDir) {
  if (!mediaId) return undefined;
  try {
    const { data } = await getJson(`${BASE}/wp-json/wp/v2/media/${mediaId}`);
    return await coverFrom(data.source_url, data.alt_text, bundleDir);
  } catch {
    return undefined;
  }
}

/** Titelbild nur übernehmen, wenn es lokal gespeichert werden konnte (Astro optimiert es dann). */
async function coverFrom(url, alt, bundleDir) {
  const src = await localizeImage(url, bundleDir);
  return src.startsWith('./') ? { src, alt: decodeEntities(alt || '') } : undefined;
}

async function importPosts() {
  log('\nBeiträge …');
  const [posts, cats] = await Promise.all([getAll('posts'), getAll('categories')]);
  const catName = Object.fromEntries(cats.map((c) => [c.id, decodeEntities(c.name)]));
  for (const p of posts) {
    const dir = path.join(CONTENT, 'posts', p.slug);
    const cover = await featuredImage(p.featured_media, dir);
    const body = await htmlToMarkdown(p.content.rendered, dir);
    await writeBundle('posts', p.slug, {
      title: stripTags(p.title.rendered),
      date: p.date.slice(0, 10),
      category: catName[p.categories?.[0]] ?? 'Allgemein',
      description: stripTags(p.excerpt?.rendered).replace(/\s*\[…\]\s*$/, '…'),
      cover: cover?.src,
      coverAlt: cover?.alt,
      wordpressId: p.id,
    }, body);
  }
}

async function importPages() {
  log('\nSeiten …');
  const pages = await getAll('pages');
  for (const p of pages) {
    // Die alte Startseite bestand nur aus automatischen Teasern – die neue Titelseite erzeugt Astro selbst.
    if (p.slug === 'startseite') continue;
    const dir = path.join(CONTENT, 'pages', p.slug);
    const body = await htmlToMarkdown(p.content.rendered, dir);
    await writeBundle('pages', p.slug, {
      title: stripTags(p.title.rendered) || p.slug,
      updated: p.modified.slice(0, 10),
      wordpressId: p.id,
    }, body);
  }
}

const toLocal = (s) => (s ? s.replace(' ', 'T').slice(0, 16) : undefined); // "2023-12-16 12:00:00" -> "2023-12-16T12:00"

/**
 * Termine liegen unter events/<JJJJ>/<MM>/<slug>/ und erscheinen unter /event/<JJJJ>/<slug>/.
 * Der Slug muss daher nur innerhalb eines Jahres eindeutig sein. WordPress-Nummerierungen
 * ("bosseltour-2") und doppelte Jahreszahlen ("6k-united-2023") werden entfernt, solange
 * der Slug im Jahr eindeutig bleibt. Die alte Adresse wird als Weiterleitung gespeichert.
 */
function eventSlugs(events) {
  const cleaned = events.map((e) => {
    const y = e.start_date.slice(0, 4);
    const slug = e.slug.replace(new RegExp(`-${y}$`), '').replace(/-\d$/, '').replace(new RegExp(`-${y}$`), '');
    return { e, year: y, slug };
  });
  const count = new Map();
  for (const c of cleaned) count.set(`${c.year}/${c.slug}`, (count.get(`${c.year}/${c.slug}`) ?? 0) + 1);
  return cleaned.map((c) => ({ ...c, slug: count.get(`${c.year}/${c.slug}`) > 1 ? c.e.slug : c.slug }));
}

async function importEvents() {
  log('\nTermine …');
  const events = await getAllEvents();
  for (const { e, year, slug } of eventSlugs(events)) {
    const relDir = path.join(year, e.start_date.slice(5, 7), slug);
    const dir = path.join(CONTENT, 'events', relDir);
    const cover = e.image?.url ? await coverFrom(e.image.url, e.image.alt, dir) : undefined;
    const body = await htmlToMarkdown(e.description, dir);
    const v = e.venue && !Array.isArray(e.venue) ? e.venue : null;
    await writeBundle('events', relDir, {
      title: stripTags(e.title),
      start: toLocal(e.start_date),
      end: toLocal(e.end_date),
      allDay: Boolean(e.all_day),
      venue: v ? {
        name: decodeEntities(v.venue ?? ''),
        address: [v.address, [v.zip, v.city].filter(Boolean).join(' ')].filter(Boolean).join(', '),
      } : undefined,
      cost: e.cost || undefined,
      website: e.website || undefined,
      cover: cover?.src,
      coverAlt: cover?.alt,
      aliases: [`/event/${e.slug}/`],
      wordpressId: e.id,
    }, body);
  }
}

async function importSiteAssets() {
  log('\nLogo …');
  await download(`${BASE}/wp-content/uploads/2024/10/GlockenturmOhneTextPfadGruen3000px.png`, path.join(ROOT, 'public/glockenturm-gruen.png'));
  await download(`${BASE}/wp-content/uploads/2024/10/GlockenturmOhneTextPfad3000px.png`, path.join(ROOT, 'public/glockenturm-schwarz.png'));
  log('   ✓ public/glockenturm-*.png');
}

log(`Import von ${BASE}${DRY ? ' (Probelauf)' : ''}`);
// --only=events,posts,pages,assets  (Standard: alles)
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const want = (part) => !only || only.includes(part);
if (want('assets')) await importSiteAssets();
if (want('posts')) await importPosts();
if (want('pages')) await importPages();
if (want('events')) await importEvents();
log('\nFertig. Bitte die erzeugten Markdown-Dateien einmal durchsehen (git diff).');
