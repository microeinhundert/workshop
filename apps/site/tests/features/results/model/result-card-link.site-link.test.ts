import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { siteLink } from '#src/features/results/model/result-card-link.ts';

/**
 * The origin the links must be on.
 */
const ORIGIN = 'https://studio.example';

describe('Site link', () => {
  it('answers the parsed href of an https URL on the origin', () => {
    assert.deepStrictEqual(siteLink(ORIGIN, 'https://studio.example/results/../results/draft-1'), Option.some('https://studio.example/results/draft-1'));
  });

  it('refuses a link with a user name or a password', () => {
    assert.deepStrictEqual(siteLink(ORIGIN, 'https://user@studio.example/results'), Option.none());
    assert.deepStrictEqual(siteLink(ORIGIN, 'https://user:secret@studio.example/results'), Option.none());
  });

  it('refuses a plain-http link, a foreign origin, a look-alike origin and text that is no URL', () => {
    assert.deepStrictEqual(siteLink(ORIGIN, 'http://studio.example/results'), Option.none());
    assert.deepStrictEqual(siteLink(ORIGIN, 'https://evil.example/results'), Option.none());
    assert.deepStrictEqual(siteLink(ORIGIN, 'https://studio.example.evil.example/results'), Option.none());
    assert.deepStrictEqual(siteLink(ORIGIN, 'not a url'), Option.none());
  });

  it('refuses a missing link', () => {
    assert.deepStrictEqual(siteLink(ORIGIN, undefined), Option.none());
  });
});
