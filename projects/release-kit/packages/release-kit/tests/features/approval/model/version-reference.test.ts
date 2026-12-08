import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Schema } from 'effect';

import { type VersionReference, VersionReferenceSchema } from '#src/features/approval/model/version-reference.ts';

/**
 * Decodes a `<package>@<version>` reference, none where it is malformed.
 */
const decodeReference = Schema.decodeUnknownOption(VersionReferenceSchema);

/**
 * A row of the reference table: the text, and the version it names (none where it is malformed).
 */
interface ReferenceRow {
  readonly decoded: Option.Option<VersionReference>;
  readonly reference: string;
  readonly title: string;
}

describe('Version reference', () => {
  it.effect.each<ReferenceRow>([
    {
      decoded: Option.some({
        version: '1.3.0',
        workspace: '@acme/widgets',
      }),
      reference: '@acme/widgets@1.3.0',
      title: "splits a scoped package's name at the last `@`",
    },
    {
      decoded: Option.some({
        version: '1.3.0-beta.0',
        workspace: 'widgets',
      }),
      reference: 'widgets@1.3.0-beta.0',
      title: 'reads an unscoped package at a prerelease',
    },
    {
      decoded: Option.none(),
      reference: 'widgets',
      title: 'refuses a package without a version',
    },
    {
      decoded: Option.none(),
      reference: '@acme/widgets',
      title: 'refuses a scoped package without a version',
    },
    {
      decoded: Option.none(),
      reference: '@acme/widgets@',
      title: 'refuses an empty version',
    },
    {
      decoded: Option.none(),
      reference: '@acme/widgets@latest',
      title: 'refuses a dist-tag in place of a version',
    },
    {
      decoded: Option.none(),
      reference: '@acme/widgets@01.2.3',
      title: 'refuses a version with a leading zero, which semver forbids',
    },
    {
      decoded: Option.none(),
      reference: '@acme/widgets@1.0.0-a..b',
      title: 'refuses a prerelease with an empty identifier',
    },
    {
      decoded: Option.none(),
      reference: '@1.3.0',
      title: 'refuses a version without a package',
    },
  ])('$title', ({ decoded, reference }) => {
    return Effect.sync(() => {
      assert.deepStrictEqual(decodeReference(reference), decoded);
    });
  });

  it.effect('encodes a version back to its reference', () => {
    return Effect.gen(function* () {
      const encoded = yield* Schema.encodeEffect(VersionReferenceSchema)({
        version: '1.3.0',
        workspace: '@acme/widgets',
      });

      assert.strictEqual(encoded, '@acme/widgets@1.3.0');
    });
  });
});
