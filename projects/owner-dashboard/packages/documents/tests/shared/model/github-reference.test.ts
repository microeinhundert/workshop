import { assert, describe, it } from '@effect/vitest';
import { Option, Schema, Struct } from 'effect';

import { GithubReferenceSchema } from '#src/shared/model/github-reference.ts';

/**
 * Reads a stored reference.
 */
const readReference = Schema.decodeUnknownOption(GithubReferenceSchema);

describe('A reference', () => {
  it('leads to an issue of the repository under its label', () => {
    const { label, number, url } = Option.getOrThrow(
      readReference({
        label: 'The plan',
        to: 'issues/12',
      }),
    );

    assert.strictEqual(label, 'The plan');
    assert.strictEqual(number, 12);
    assert.match(url, /^https:\/\/github\.com\/[\w-]+\/[\w-]+\/issues\/12$/u);
  });

  it('is called by its number where it has no label', () => {
    assert.deepStrictEqual(
      Option.map(
        readReference({
          to: 'pull/7',
        }),
        Struct.get('label'),
      ),
      Option.some('7'),
    );
  });

  it.each([{ to: 'https://example.com' }, { to: 'issues/12/../../x' }, { to: 'issues/' }, { to: 'pull/1e3' }, { to: 'data:text/html,1' }, { to: '/issues/1' }])('is none where the path is $to', ({ to }) => {
    assert.deepStrictEqual(
      readReference({
        to,
      }),
      Option.none(),
    );
  });
});
