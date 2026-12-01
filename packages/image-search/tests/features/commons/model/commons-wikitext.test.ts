import { assert, describe, it } from '@effect/vitest';

import { wikitextLinksAsText } from '#src/features/commons/model/commons-wikitext.ts';

describe('Commons wikitext links', () => {
  it.each<{
    readonly expected: string;
    readonly name: string;
    readonly text: string;
  }>([
    {
      expected: 'in Kärnten',
      name: 'a piped link with an interwiki prefix',
      text: 'in [[:en:Carinthia|Kärnten]]',
    },
    {
      expected: 'Vienna',
      name: 'a piped link',
      text: '[[Wien|Vienna]]',
    },
    {
      expected: 'Vienna',
      name: 'a plain link',
      text: '[[Vienna]]',
    },
    {
      expected: 'Carinthia',
      name: 'a plain link with an interwiki prefix',
      text: '[[:en:Carinthia]]',
    },
    {
      expected: 'Alps',
      name: 'a plain link with a namespace prefix',
      text: '[[Category:Alps]]',
    },
    {
      expected: 'Wien and Graz',
      name: 'several links',
      text: '[[Wien]] and [[:de:Graz|Graz]]',
    },
    {
      expected: 'no links',
      name: 'no link',
      text: 'no links',
    },
  ])('turns $name into its text', ({ expected, text }) => {
    assert.strictEqual(wikitextLinksAsText(text), expected);
  });
});
