import { assert, describe, it } from '@effect/vitest';
import { SITE_URL, SOCIAL_CARD_ALT } from 'virtual:docs-site';

import { pageMeta } from '#src/shared/model/page-meta.ts';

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
          title: 'Quick start | Fixture',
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
          content: `${SITE_URL}docs/getting-started/quick-start`,
          property: 'og:url',
        },
        {
          content: 'Fixture',
          property: 'og:site_name',
        },
        {
          content: 'article',
          property: 'og:type',
        },
        {
          content: `${SITE_URL}social-card.png`,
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
          content: SOCIAL_CARD_ALT,
          property: 'og:image:alt',
        },
        {
          content: 'summary_large_image',
          name: 'twitter:card',
        },
        {
          href: `${SITE_URL}docs/getting-started/quick-start`,
          rel: 'canonical',
          tagName: 'link',
        },
      ],
    );
  });

  it('gives a description that quotes code to a search engine and a link preview without the backticks', () => {
    const tags = pageMeta({
      description: 'Answers with a `ReturnValue` alone.',
      path: 'docs/reference/set-show',
      title: 'SetShow',
    });

    assert.deepInclude(tags, {
      content: 'Answers with a ReturnValue alone.',
      name: 'description',
    });
    assert.deepInclude(tags, {
      content: 'Answers with a ReturnValue alone.',
      property: 'og:description',
    });
  });

  it("titles the landing page with the site's name alone, as a website", () => {
    const tags = pageMeta({
      description: 'Guardrails.',
      path: '',
      title: 'Fixture',
    });

    assert.deepStrictEqual(tags[0], {
      title: 'Fixture',
    });
    assert.deepStrictEqual(tags[4], {
      content: SITE_URL,
      property: 'og:url',
    });
    assert.deepStrictEqual(tags[6], {
      content: 'website',
      property: 'og:type',
    });
  });
});
