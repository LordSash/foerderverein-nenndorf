import type { ImageMetadata } from 'astro';
import path from 'node:path';

// Alle Bilder aus den Content-Bundles, damit wir auch das erste Bild im Text
// eines Beitrags als Vorschaubild (optimiert) verwenden können.
const all = import.meta.glob<{ default: ImageMetadata }>('/src/content/**/*.{jpg,jpeg,png,webp,avif,gif}', {
  eager: true,
});

/** Löst einen relativen Bildpfad ("./foto.jpg") relativ zur Markdown-Datei auf. */
export function resolveBundleImage(filePath: string | undefined, rel?: string): ImageMetadata | undefined {
  if (!filePath || !rel?.startsWith('./')) return undefined;
  const key = '/' + path.posix.join(path.posix.dirname(filePath), rel);
  return all[key]?.default;
}

export function teaserImage(entry: {
  filePath?: string;
  body?: string;
  data: { cover?: ImageMetadata; coverAlt?: string };
}): { src: ImageMetadata; alt: string } | undefined {
  if (entry.data.cover) return { src: entry.data.cover, alt: entry.data.coverAlt ?? '' };
  const m = entry.body?.match(/!\[([^\]]*)\]\((\.\/[^)\s]+)/);
  const src = resolveBundleImage(entry.filePath, m?.[2]);
  return src ? { src, alt: m?.[1] ?? '' } : undefined;
}
