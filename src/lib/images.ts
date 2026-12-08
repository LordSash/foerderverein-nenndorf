import type { ImageMetadata } from 'astro';
import path from 'node:path';

// Alle Bilder aus den Content-Bundles, damit wir auch das erste Bild im Text
// eines Beitrags als Vorschaubild (optimiert) verwenden können.
const all = import.meta.glob<{ default: ImageMetadata }>('/src/content/**/*.{jpg,jpeg,png,webp,avif,gif}', {
  eager: true,
});

/** Löst einen relativen Bildpfad aus einem Markdown-Bundle auf. */
export function resolveBundleImage(collection: string, id: string, rel?: string): ImageMetadata | undefined {
  if (!rel || !rel.startsWith('./')) return undefined;
  const key = path.posix.join('/src/content', collection, id, rel);
  return all[key]?.default;
}

export function teaserImage(
  collection: 'posts' | 'events',
  entry: { id: string; body?: string; data: { cover?: ImageMetadata; coverAlt?: string; title: string } },
): { src: ImageMetadata; alt: string } | undefined {
  if (entry.data.cover) return { src: entry.data.cover, alt: entry.data.coverAlt ?? '' };
  const m = entry.body?.match(/!\[([^\]]*)\]\((\.\/[^)\s]+)/);
  const src = resolveBundleImage(collection, entry.id, m?.[2]);
  return src ? { src, alt: m?.[1] ?? '' } : undefined;
}
