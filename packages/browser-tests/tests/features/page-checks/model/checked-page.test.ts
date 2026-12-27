import { assert, describe, it } from '@effect/vitest';

import { checkedPage, pageName } from '#src/features/page-checks/model/checked-page.ts';

describe('checked pages', () => {
  it('name the root page home', () => {
    assert.strictEqual(pageName('/'), 'home');
    assert.strictEqual(pageName('/?tab=1'), 'home');
  });

  it('name a page after the words of its path, lower case and joined by hyphens, without its query and fragment', () => {
    assert.strictEqual(pageName('/blog/My Post?page=2'), 'blog-my-post');
    assert.strictEqual(pageName('/docs/getting_started/#install'), 'docs-getting-started');
  });

  it('take the name from the path where a page names none, and keep the name it gives', () => {
    assert.deepStrictEqual(checkedPage('/pricing'), {
      name: 'pricing',
      path: '/pricing',
    });
    assert.deepStrictEqual(
      checkedPage({
        path: '/pricing',
      }),
      {
        name: 'pricing',
        path: '/pricing',
      },
    );
    assert.deepStrictEqual(
      checkedPage({
        name: 'plans',
        path: '/pricing?currency=eur',
      }),
      {
        name: 'plans',
        path: '/pricing?currency=eur',
      },
    );
  });
});
