import { assert, describe, it } from '@effect/vitest';

import { creditHeaders } from '#src/app/http/credit-headers.ts';

describe('Credit headers of a download', () => {
  it('carry no header for a scene that came from no snapshot', () => {
    assert.deepStrictEqual(creditHeaders(undefined), {});
  });

  it('percent-encode the credit line and the page of the photograph', () => {
    const headers = creditHeaders({
      attribution: 'Zoë “Lee” / Wikimedia Commons',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Photo_1.jpg',
    });

    assert.deepStrictEqual(headers, {
      'x-scene-attribution': 'Zo%C3%AB%20%E2%80%9CLee%E2%80%9D%20%2F%20Wikimedia%20Commons',
      'x-scene-source': 'https%3A%2F%2Fcommons.wikimedia.org%2Fwiki%2FFile%3APhoto_1.jpg',
    });
  });

  it('replace a lone surrogate of the provider’s text instead of throwing', () => {
    const headers = creditHeaders({
      attribution: 'Ada \uD800 Example',
      sourceUrl: 'https://example.org/a',
    });

    assert.deepStrictEqual(headers, {
      'x-scene-attribution': 'Ada%20%EF%BF%BD%20Example',
      'x-scene-source': 'https%3A%2F%2Fexample.org%2Fa',
    });
  });

  it('carry the share-alike warning of a share-alike scene', () => {
    const headers = creditHeaders({
      attribution: 'Ada',
      sourceUrl: 'https://example.org/a',
      warning: 'Share alike: yes',
    });

    assert.deepStrictEqual(headers, {
      'x-scene-attribution': 'Ada',
      'x-scene-source': 'https%3A%2F%2Fexample.org%2Fa',
      'x-scene-warning': 'Share%20alike%3A%20yes',
    });
  });
});
