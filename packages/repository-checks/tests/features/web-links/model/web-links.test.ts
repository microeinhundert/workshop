import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { linkReport, linkState, webLinks } from '#src/features/web-links/model/web-links.ts';

describe('web links', () => {
  it('lists each address once with its places, from inline links and definitions, without its section', () => {
    const links = webLinks([
      {
        path: 'docs/guide.md',
        text: '[a](https://site.test/page#one) and [b](https://site.test/wiki/Rust_(language))\n\n[c]: https://other.test/x\n',
      },
      {
        path: 'README.md',
        text: '[a](<https://site.test/page>)\n',
      },
    ]);

    assert.deepStrictEqual(links, [
      {
        places: ['docs/guide.md:1', 'README.md:1'],
        url: 'https://site.test/page',
      },
      {
        places: ['docs/guide.md:1'],
        url: 'https://site.test/wiki/Rust_(language)',
      },
      {
        places: ['docs/guide.md:3'],
        url: 'https://other.test/x',
      },
    ]);
  });

  it('leaves out code, changelogs, the names kept for examples, the own machine and this repository', () => {
    const links = webLinks([
      {
        path: 'docs/guide.md',
        text: '`[a](https://site.test/code)`\n```md\n[b](https://site.test/block)\n```\n[c](https://example.com/x) [d](http://localhost:3000) [e](http://127.0.0.1/x) [f](https://github.com/microeinhundert/kit/issues/1) [g](docs/other.md)\n',
      },
      {
        path: 'packages/kit/CHANGELOG.md',
        text: '[a](https://site.test/old)\n',
      },
    ]);

    assert.deepStrictEqual(links, []);
  });

  it('counts a page as gone only by the statuses that say so', () => {
    assert.deepStrictEqual(Array.map([200, 304, 404, 410, 403, 429, 500], linkState), ['reached', 'reached', 'gone', 'gone', 'untold', 'untold', 'untold']);
  });

  it('reports the gone and the untold with their places, and counts the rest', () => {
    const report = linkReport([
      {
        places: ['a.md:1', 'b.md:2'],
        state: 'gone',
        url: 'https://site.test/gone',
      },
      {
        places: ['a.md:3'],
        state: 'reached',
        url: 'https://site.test/there',
      },
    ]);

    assert.strictEqual(report, 'Gone (1):\n- https://site.test/gone\n    a.md:1\n    b.md:2\n\n1 of 2 addresses answered with a page.');
  });
});
