import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;
export type Event = CollectionEntry<'events'>;

const isLive = ({ data }: { data: { draft?: boolean } }) => import.meta.env.DEV || !data.draft;

/** Beitrag mit Datum in der Zukunft? (Wird erst ab diesem Tag veröffentlicht.) */
export const isScheduled = (post: Post, now = new Date()) => post.data.date.valueOf() > now.valueOf();

/**
 * Veröffentlichte Beiträge, neueste zuerst. Beiträge mit Datum in der Zukunft werden erst
 * ab diesem Tag gebaut – der nächtliche Build schaltet sie frei. In der lokalen Vorschau
 * (npm run dev) sind sie sichtbar und als "geplant" markiert.
 */
export async function getPosts(): Promise<Post[]> {
  return (await getCollection('posts', isLive))
    .filter((p) => import.meta.env.DEV || !isScheduled(p))
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** Termine, neueste zuerst. */
export async function getEvents(): Promise<Event[]> {
  return (await getCollection('events', isLive)).sort((a, b) => b.data.start.localeCompare(a.data.start));
}

/**
 * Kommende Termine (aufsteigend). Die Seite ist statisch – damit vergangene Termine
 * verschwinden, baut die GitHub Action die Seite jede Nacht neu.
 */
export async function getUpcomingEvents(now = new Date()): Promise<Event[]> {
  const today = now.toISOString().slice(0, 10);
  return (await getEvents())
    .filter((e) => (e.data.end ?? e.data.start).slice(0, 10) >= today)
    .reverse();
}

export async function getPastEvents(now = new Date()): Promise<Event[]> {
  const today = now.toISOString().slice(0, 10);
  return (await getEvents()).filter((e) => (e.data.end ?? e.data.start).slice(0, 10) < today);
}

/** Kurzer Anreißer aus dem Markdown-Text. */
export function excerpt(entry: { body?: string; data: { description?: string } }, max = 220): string {
  if (entry.data.description) return entry.data.description;
  const text = (entry.body ?? '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  return text.slice(0, text.lastIndexOf(' ', max)) + ' …';
}

/** Erstes Bild aus dem Markdown-Text (für Beiträge ohne Titelbild). */
export function firstImage(entry: { body?: string }): string | undefined {
  return entry.body?.match(/!\[[^\]]*\]\(([^)\s]+)/)?.[1];
}

/** Grenze für "ältere" Termine: heute vor einem Jahr (JJJJ-MM-TT). */
export function oneYearAgo(now = new Date()): string {
  const d = new Date(now);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
}

/** Vergangene Termine aufgeteilt: aus dem letzten Jahr und ältere. */
export async function getPastEventsSplit(now = new Date()): Promise<{ recent: Event[]; older: Event[] }> {
  const cutoff = oneYearAgo(now);
  const past = await getPastEvents(now);
  const endDay = (e: Event) => (e.data.end ?? e.data.start).slice(0, 10);
  return { recent: past.filter((e) => endDay(e) >= cutoff), older: past.filter((e) => endDay(e) < cutoff) };
}

/** Beiträge, die zu einem Termin gehören (Berichte), je Termin-ID – neueste zuerst. */
export async function getReportsByEvent(): Promise<Map<string, Post[]>> {
  const map = new Map<string, Post[]>();
  for (const p of await getPosts()) {
    if (!p.data.event) continue;
    map.set(p.data.event.id, [...(map.get(p.data.event.id) ?? []), p]);
  }
  return map;
}
