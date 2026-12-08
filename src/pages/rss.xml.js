import rss from '@astrojs/rss';
import { getPosts, excerpt } from '../lib/content';
import { SITE } from '../lib/site';
import { url } from '../lib/url';

export async function GET(context) {
  const posts = await getPosts();
  return rss({
    title: SITE.title,
    description: SITE.description,
    site: new URL(import.meta.env.BASE_URL, context.site),
    items: posts.map((p) => ({
      title: p.data.title,
      pubDate: p.data.date,
      description: excerpt(p, 400),
      link: url(`/${p.id}/`),
      categories: [p.data.category],
    })),
    customData: '<language>de-de</language>',
  });
}
