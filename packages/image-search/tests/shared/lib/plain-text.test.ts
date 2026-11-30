import { assert, describe, it } from '@effect/vitest';
import { pipe, String } from 'effect';

import { plainText } from '#src/shared/lib/plain-text.ts';

describe('plainText', () => {
  it.each<{
    readonly expected: string;
    readonly markup: string;
    readonly name: string;
  }>([
    {
      expected: 'a b',
      markup: 'a&#160;b',
      name: 'a decimal reference',
    },
    {
      expected: "it's",
      markup: 'it&#x27;s',
      name: 'a hexadecimal reference',
    },
    {
      expected: "it's",
      markup: 'it&#X27;s',
      name: 'a hexadecimal reference with a capital X',
    },
    {
      expected: 'Café',
      markup: 'Caf&eacute;',
      name: 'a named reference beyond the basic five',
    },
    {
      expected: 'Tom & Jerry "x"',
      markup: 'Tom &amp; Jerry &quot;x&quot;',
      name: 'the basic named references',
    },
    {
      expected: '<script>',
      markup: '&lt;script&gt;',
      name: 'an escaped tag, which stays inert text',
    },
    {
      expected: '&lt;',
      markup: '&amp;lt;',
      name: 'a reference to an ampersand, which resolves once',
    },
    {
      expected: '&unknown; &#0; &#xD800; &#99999999;',
      markup: '&unknown; &#0; &#xD800; &#99999999;',
      name: 'references that name no character, which stay as written',
    },
    {
      expected: '&lt;',
      markup: '&#38;lt;',
      name: 'a numeric reference to an ampersand, which resolves once',
    },
    {
      expected: 'kept',
      markup: '<script>alert(1)</script><b>kept</b>',
      name: 'a script element',
    },
  ])('resolves $name', ({ expected, markup }) => {
    assert.strictEqual(plainText(markup), expected);
  });

  it('reads many unclosed script elements and tags in linear time', () => {
    const unclosedScripts = plainText(`before${pipe('<script ', String.repeat(50_000))}`);
    const unclosedTags = plainText(`before${pipe('<a ', String.repeat(50_000))}after`);

    assert.deepStrictEqual([unclosedScripts, unclosedTags.length > 0], ['before', true]);
  });
});
