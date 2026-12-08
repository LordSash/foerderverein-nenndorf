import { defineCollection, reference } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/, 'Format: JJJJ-MM-TT oder JJJJ-MM-TTThh:mm');

/** Beiträge: src/content/posts/<slug>/index.md – erscheinen unter /<slug>/ */
const posts = defineCollection({
  loader: glob({ pattern: '**/index.md', base: './src/content/posts', generateId: ({ entry }) => entry.split('/')[0] }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      category: z.string().default('Allgemein'),
      description: z.string().optional(),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      /** Termin, zu dem dieser Beitrag gehört (Bericht/Rückblick), z. B. "2026/34-nenndorfer-weihnachtsmarkt" */
      event: reference('events').optional(),
      draft: z.boolean().default(false),
      wordpressId: z.number().optional(),
    }),
});

/**
 * Termine: src/content/events/<JJJJ>/<MM>/<slug>/index.md – erscheinen unter /event/<JJJJ>/<slug>/.
 * Die ID ist "<JJJJ>/<slug>"; der Slug muss also nur innerhalb eines Jahres eindeutig sein.
 */
const events = defineCollection({
  loader: glob({
    pattern: '*/*/*/index.md',
    base: './src/content/events',
    generateId: ({ entry }) => {
      const [year, , slug] = entry.split('/');
      return `${year}/${slug}`;
    },
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      start: localDateTime,
      end: localDateTime.optional(),
      allDay: z.boolean().default(false),
      venue: z.object({ name: z.string(), address: z.string().optional() }).optional(),
      cost: z.string().optional(),
      website: z.string().optional(),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      draft: z.boolean().default(false),
      /** Frühere Adressen, die auf diesen Termin weiterleiten sollen, z. B. "/event/bosseltour-2/" */
      aliases: z.array(z.string()).default([]),
      wordpressId: z.number().optional(),
    }),
});

/** Feste Seiten (Impressum, Datenschutz, Intern …) – erscheinen unter /<slug>/ */
const pages = defineCollection({
  loader: glob({ pattern: '**/index.md', base: './src/content/pages', generateId: ({ entry }) => entry.split('/')[0] }),
  schema: z.object({
    title: z.string(),
    updated: z.coerce.date().optional(),
    /** Nur für die Seite "verein": Überschrift und Kurztext auf der Startseite */
    intro: z.object({ headline: z.string(), text: z.string() }).optional(),
    draft: z.boolean().default(false),
    wordpressId: z.number().optional(),
  }),
});

export const collections = { posts, events, pages };
