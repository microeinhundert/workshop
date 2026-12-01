import { assert, describe, it } from '@effect/vitest';

import { brokenLinks, type BuiltPage } from '#src/shared/model/site-links.ts';

/**
 * The built pages of a small site, by their path below the base path.
 */
const PAGES: readonly BuiltPage[] = [
  {
    html: '<a href="/flux-person-compose-studio/docs">Docs</a><a href="https://example.com/x#y">Out</a>',
    path: '',
  },
  {
    html: '<h2 id="a-hook-fails-closed">A hook</h2><a href="/flux-person-compose-studio/docs/guides/testing#run-it">Testing</a><a href="#a-hook-fails-closed">Here</a>',
    path: 'docs',
  },
  {
    html: '<h2 id="run-it">Run it</h2><a href="/flux-person-compose-studio/docs/missing">Gone</a><a href="/flux-person-compose-studio/docs#no-such-heading">Lost</a>',
    path: 'docs/guides/testing',
  },
  {
    html: '<h2 id="policy">Policy</h2><a href="/flux-person-compose-studio/docs/glossary/#policy">Self</a><a href="#nowhere">Nowhere</a><a href="/flux-person-compose-studio/assets/app.css">CSS</a>',
    path: 'docs/glossary',
  },
];

describe('brokenLinks', () => {
  it('names each link to a page the site does not have and each link to a heading its page does not have, and nothing else', () => {
    assert.deepStrictEqual(brokenLinks(PAGES, '/flux-person-compose-studio/', ['assets/app.css']), [
      'docs/guides/testing links /flux-person-compose-studio/docs/missing: no such page',
      'docs/guides/testing links /flux-person-compose-studio/docs#no-such-heading: docs has no heading no-such-heading',
      'docs/glossary links #nowhere: docs/glossary has no heading nowhere',
    ]);
  });

  it('names a link to a file the site does not serve', () => {
    assert.deepStrictEqual(
      brokenLinks(
        [
          {
            html: '<a href="/flux-person-compose-studio/llms.txt">llms</a>',
            path: '',
          },
        ],
        '/flux-person-compose-studio/',
        [],
      ),
      ['(landing page) links /flux-person-compose-studio/llms.txt: no such page'],
    );
  });

  it('reads a fragment that does not percent-decode as it is written', () => {
    assert.deepStrictEqual(
      brokenLinks(
        [
          {
            html: '<h2 id="100%zz">100%</h2><a href="#100%zz">x</a><a href="#50%zz">y</a>',
            path: 'docs',
          },
        ],
        '/flux-person-compose-studio/',
        [],
      ),
      ['docs links #50%zz: docs has no heading 50%zz'],
    );
  });

  it('reads the entities React writes in an href and a percent-encoded fragment', () => {
    assert.deepStrictEqual(
      brokenLinks(
        [
          {
            html: '<h2 id="über">Ü</h2><a href="/flux-person-compose-studio/docs?a=1&amp;b=2#%C3%BCber">x</a>',
            path: 'docs',
          },
        ],
        '/flux-person-compose-studio/',
        [],
      ),
      [],
    );
  });
});
