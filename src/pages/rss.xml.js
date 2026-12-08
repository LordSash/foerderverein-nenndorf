import rss from '@astrojs/rss';
import { getPosts, excerpt } from '../lib/content';
import { SITE } from '../lib/site';

export async function GET(context) {
  const posts = await getPosts();
  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site,
    items: posts.map((p) => ({
      title: p.data.title,
      pubDate: p.data.date,
      description: excerpt(p, 400),
      link: `/${p.id}/`,
      categories: [p.data.category],
    })),
    customData: '<language>de-de</language>',
  });
}
