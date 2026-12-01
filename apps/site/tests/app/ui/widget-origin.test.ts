import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { pinnedOrigin } from '#src/app/ui/widget-origin.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';

describe('Widget origin', () => {
  it('is the origin the server wrote into the document', () => {
    assert.strictEqual(pinnedOrigin(Option.some('https://studio.example.org')), 'https://studio.example.org');
  });

  it('is the Studio origin for a document that names none', () => {
    assert.strictEqual(pinnedOrigin(Option.none()), STUDIO_ORIGIN);
  });

  it('is the Studio origin for a document that names something that is no https origin', () => {
    assert.strictEqual(pinnedOrigin(Option.some('http://studio.example.org/path')), STUDIO_ORIGIN);
  });

  it.each([
    {
      written: 'https://Studio.example.org',
    },
    {
      written: 'https://studio.example.org:443',
    },
  ])('is the Studio origin for $written, which no parsed link origin equals', ({ written }) => {
    assert.strictEqual(pinnedOrigin(Option.some(written)), STUDIO_ORIGIN);
  });
});
