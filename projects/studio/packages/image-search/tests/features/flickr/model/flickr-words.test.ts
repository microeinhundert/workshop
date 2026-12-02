import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { flickrWordsOf } from '#src/features/flickr/model/flickr-words.ts';

describe('Flickr search words', () => {
  it('keeps the words of a plain search as text, with no tags and no area', () => {
    assert.deepStrictEqual(flickrWordsOf('Germany street'), {
      bbox: Option.none(),
      tags: [],
      text: 'Germany street',
    });
  });

  it('turns the OR-ed synonyms of a scene into tags of which any may match, without spaces', () => {
    assert.deepStrictEqual(flickrWordsOf('Germany ("Straßencafé" OR "beer garden" OR "Café-Terrasse")'), {
      bbox: Option.none(),
      tags: ['straßencafé', 'beergarden', 'caféterrasse'],
      text: 'Germany',
    });
  });

  it('turns the nearcoord term into the bounding box of its circle', () => {
    assert.deepStrictEqual(flickrWordsOf('Hamburg nearcoord:10km,53.55,10')?.bbox, Option.some('9.8488,53.4602,10.1512,53.6398'));
  });

  it('keeps a box near a pole finite', () => {
    assert.deepStrictEqual(flickrWordsOf('Pole nearcoord:10km,90,0').bbox, Option.some('-8.9831,89.9102,8.9831,90.0898'));
  });
});
