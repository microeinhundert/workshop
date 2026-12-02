import { assert, describe, it } from '@effect/vitest';

import { flickrLicencesOf, licenceOf, searchableLicenceIds } from '#src/features/flickr/model/flickr-licence.ts';
import { FlickrLicencesResponseSchema } from '#src/features/flickr/model/flickr-responses.ts';

/**
 * A licence list whose ids Flickr numbered differently from the usual: the finder resolves by terms, not by ids.
 */
const RENUMBERED = FlickrLicencesResponseSchema.make({
  licenses: {
    license: [
      {
        id: 41,
        name: 'Attribution License',
        url: 'https://creativecommons.org/licenses/by/4.0/',
      },
      {
        id: 42,
        name: 'Attribution-NoDerivs License',
        url: 'https://creativecommons.org/licenses/by-nd/4.0/',
      },
      {
        id: 43,
        name: 'Public Domain Mark',
        url: 'http://creativecommons.org/publicdomain/mark/1.0/',
      },
      {
        id: 44,
        name: 'Attribution-NonCommercial-ShareAlike License',
        url: 'https://creativecommons.org/licenses/by-nc-sa/2.0',
      },
      {
        id: 45,
        name: 'No known copyright restrictions',
        url: 'https://www.flickr.com/commons/usage/',
      },
    ],
  },
  stat: 'ok',
});

describe('Flickr licences', () => {
  const licences = flickrLicencesOf(RENUMBERED);

  it('classifies a licence by the address of its terms, with its version', () => {
    assert.deepStrictEqual(licenceOf(licences, 41), {
      kind: 'cc-by',
      name: 'CC BY 4.0',
      url: 'https://creativecommons.org/licenses/by/4.0/',
    });
  });

  it('asks a search for the licences a noncommercial use may pass, never a no-derivatives one', () => {
    assert.strictEqual(searchableLicenceIds(licences), '41,43,44');
  });

  it('leaves the licences it cannot classify unknown, such as a restriction note of Flickr’s own', () => {
    assert.deepStrictEqual(
      [licenceOf(licences, 45), licenceOf(licences, 999)],
      [
        {
          kind: 'unknown',
        },
        {
          kind: 'unknown',
        },
      ],
    );
  });

  it('keeps a no-derivatives licence classified, so a photograph under it is judged and dropped', () => {
    assert.strictEqual(licenceOf(licences, 42).kind, 'cc-by-nd');
  });
});
