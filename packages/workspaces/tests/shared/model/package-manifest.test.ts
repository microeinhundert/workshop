import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { DEPENDENCY_FIELDS, PackageManifestSchema } from '#src/shared/model/package-manifest.ts';

/**
 * Decodes a value as a `package.json`.
 */
const decodeManifestValue = Schema.decodeUnknownEffect(PackageManifestSchema);

describe('package manifest', () => {
  it('names the manifest fields that hold dependencies by kind', () => {
    assert.deepStrictEqual(DEPENDENCY_FIELDS, ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']);
  });

  it.effect.each(DEPENDENCY_FIELDS)(
    'decodes the dependencies of `%s`',
    Effect.fnUntraced(function* (field) {
      const dependencies = {
        effect: '4.2.1',
      };

      const manifest = yield* decodeManifestValue({
        [field]: dependencies,
      });

      assert.deepStrictEqual(manifest[field], dependencies);
    }),
  );

  it.effect(
    'refuses a dependency field that is no map of ranges',
    Effect.fnUntraced(function* () {
      const failure = yield* decodeManifestValue({
        devDependencies: ['effect'],
      }).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'SchemaError');
    }),
  );

  it.effect(
    'decodes the type, url and directory of a repository object',
    Effect.fnUntraced(function* () {
      const repository = {
        directory: 'packages/demo',
        type: 'git',
        url: 'git+https://github.com/demo/demo.git',
      };

      const manifest = yield* decodeManifestValue({
        repository,
      });

      assert.deepStrictEqual(manifest.repository, repository);
    }),
  );
});
