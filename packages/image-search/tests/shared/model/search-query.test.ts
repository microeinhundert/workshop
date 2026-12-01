import { assert, describe, it } from '@effect/vitest';

import { placeNameOf, searchQueryOf } from '#src/shared/model/search-query.ts';

describe('Search query', () => {
  it('holds to the place when nothing is asked', () => {
    assert.strictEqual(searchQueryOf({}), 'Germany');
  });

  it('passes free text through after the place', () => {
    assert.strictEqual(
      searchQueryOf({
        text: '  Wochenmarkt Köln ',
      }),
      'Germany Wochenmarkt Köln',
    );
  });

  it('leaves out blank free text', () => {
    assert.strictEqual(
      searchQueryOf({
        text: '   ',
      }),
      'Germany',
    );
  });

  it('ORs the quoted German and English synonyms of a scene after the place', () => {
    const query = searchQueryOf({
      scene: 'gastronomy',
    });

    assert.match(query, /^Germany \("Biergarten" OR .*"Straßencafé".*"café terrace".*\)$/u);
  });

  it('combines a scene and free text', () => {
    const query = searchQueryOf({
      scene: 'events',
      text: 'Sommer',
    });

    assert.match(query, /^Germany \("Stadtfest" OR .*\) Sommer$/u);
  });

  it('asks for no word of authenticity', () => {
    const query = searchQueryOf({
      scene: 'domestic',
    });

    assert.notMatch(query, /sooc|candid/iu);
  });

  it('holds to the name of the chosen place, quoted when it has several words', () => {
    assert.strictEqual(
      searchQueryOf({
        place: 'mainz',
      }),
      'Mainz nearcoord:11km,49.98,8.275',
    );

    assert.strictEqual(
      searchQueryOf({
        place: 'greek-islands',
      }),
      '"Greek islands" nearcoord:285km,36.3,25.85',
    );
  });

  it('holds to the name of the chosen country when no place is chosen, and prefers the place', () => {
    assert.strictEqual(
      searchQueryOf({
        country: 'ES',
      }),
      'Spain',
    );

    assert.strictEqual(
      searchQueryOf({
        country: 'DE',
        place: 'hamburg',
        text: 'Hafen',
      }),
      'Hamburg nearcoord:30km,53.575,10.025 Hafen',
    );
  });

  it('names the place of a search: the place, else the country, else Germany', () => {
    assert.deepStrictEqual(
      [
        placeNameOf({
          country: 'ES',
          place: 'mallorca',
        }),
        placeNameOf({
          country: 'ES',
        }),
        placeNameOf({}),
      ],
      ['Mallorca', 'Spain', 'Germany'],
    );
  });
});
