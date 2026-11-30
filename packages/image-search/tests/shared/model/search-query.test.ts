import { assert, describe, it } from '@effect/vitest';

import { searchQueryOf } from '#src/shared/model/search-query.ts';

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
});
