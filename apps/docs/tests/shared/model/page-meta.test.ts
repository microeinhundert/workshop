import { assert, describe, it } from '@effect/vitest';

import { pageMeta, sitemap } from '#src/shared/model/page-meta.ts';

describe('page meta', () => {
  it("gives a docs page its title after the site's name, its description, Open Graph and card tags with the social card, and its canonical URL", () => {
    assert.deepStrictEqual(
      pageMeta({
        description: 'How a hook call is decided.',
        path: 'docs/getting-started/quick-start',
        title: 'Quick start',
      }),
      [
        {
          title: 'Quick start | harness-kit',
        },
        {
          content: 'How a hook call is decided.',
          name: 'description',
        },
        {
          content: 'Quick start',
          property: 'og:title',
        },
        {
          content: 'How a hook call is decided.',
          property: 'og:description',
        },
        {
          content: 'https://microeinhundert.github.io/flux-person-compose-studio/docs/getting-started/quick-start',
          property: 'og:url',
        },
        {
          content: 'harness-kit',
          property: 'og:site_name',
        },
        {
          content: 'article',
          property: 'og:type',
        },
        {
          content: 'https://microeinhundert.github.io/flux-person-compose-studio/social-card.png',
          property: 'og:image',
        },
        {
          content: '1200',
          property: 'og:image:width',
        },
        {
          content: '630',
          property: 'og:image:height',
        },
        {
          content: 'harness-kit: guardrails for coding agents',
          property: 'og:image:alt',
        },
        {
          content: 'summary_large_image',
          name: 'twitter:card',
        },
        {
          href: 'https://microeinhundert.github.io/flux-person-compose-studio/docs/getting-started/quick-start',
          rel: 'canonical',
          tagName: 'link',
        },
      ],
    );
  });

  it("titles the landing page with the site's name alone, as a website", () => {
    const tags = pageMeta({
      description: 'Guardrails.',
      path: '',
      title: 'harness-kit',
    });

    assert.deepStrictEqual(tags[0], {
      title: 'harness-kit',
    });
    assert.deepStrictEqual(tags[4], {
      content: 'https://microeinhundert.github.io/flux-person-compose-studio/',
      property: 'og:url',
    });
    assert.deepStrictEqual(tags[6], {
      content: 'website',
      property: 'og:type',
    });
  });

  it('writes a sitemap that lists every page by its absolute URL', () => {
    assert.strictEqual(
      sitemap(['', 'docs', 'docs/faq']),
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>https://microeinhundert.github.io/flux-person-compose-studio/</loc></url>\n<url><loc>https://microeinhundert.github.io/flux-person-compose-studio/docs</loc></url>\n<url><loc>https://microeinhundert.github.io/flux-person-compose-studio/docs/faq</loc></url>\n</urlset>\n',
    );
  });
});
