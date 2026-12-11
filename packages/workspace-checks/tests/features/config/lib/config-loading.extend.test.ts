import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Path, Schema } from 'effect';

import { CheckIdSchema } from '#src/features/check/model/check.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { checkConstructor } from '#src/features/config/model/check-constructor.ts';
import { temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';
import { loadedIn, ROOT_MANIFEST } from '#tests/helpers/loaded-config.ts';
import { FORBIDDEN_FILE } from '#tests/helpers/stand-in-check.ts';

/**
 * A constructor whose Check is on by default under the id `license`, and reports nothing.
 */
const LICENSE_BY_DEFAULT = checkConstructor({
  defaultId: CheckIdSchema.make('license'),
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: () => {
        return Effect.succeed([]);
      },
    };
  },
  name: 'license',
  options: Schema.Struct({}),
});

layer(NodeServices.layer)('Config loading of an extend chain', (it) => {
  it.effect("replaces the central configuration's top-level fields an extending file sets and keeps the others", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryRepository({
        'central/workspace-checks.config.json': {
          baseline: 'central-baseline.json',
          checks: [],
          layout: {
            shared: ['libs/*'],
          },
          projectFiles: {
            required: ['README.md'],
          },
        },
        'package.json': ROOT_MANIFEST,
        'workspace-checks.config.json': {
          baseline: 'baseline.json',
          checks: [],
          extend: './central/workspace-checks.config.json',
          layout: {
            shared: ['tools/*'],
          },
        },
      });

      const file = path.join(root, 'workspace-checks.config.json');
      const config = yield* loadConfig([FORBIDDEN_FILE], file);

      assert.deepStrictEqual(config.description.layout, {
        shared: ['tools/*'],
      });

      assert.deepStrictEqual(config.description.projectFiles, {
        required: ['README.md'],
      });

      assert.deepStrictEqual(config.baseline, Option.some(path.join(root, 'baseline.json')));
      assert.deepStrictEqual(config.files, [file, path.join(root, 'central/workspace-checks.config.json')]);
    });
  });

  it.effect("leaves the baseline at the repository's default when only the central configuration sets one, since the baseline lives in the extending repository", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryRepository({
        'central/workspace-checks.config.json': {
          baseline: 'central-baseline.json',
          checks: [],
        },
        'package.json': ROOT_MANIFEST,
        'workspace-checks.config.json': {
          checks: [],
          extend: './central/workspace-checks.config.json',
        },
      });

      const config = yield* loadConfig([FORBIDDEN_FILE], path.join(root, 'workspace-checks.config.json'));

      assert.deepStrictEqual(config.baseline, Option.none());
    });
  });

  it.effect('names the central configuration file when an entry of it does not decode, not the file that extends it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryRepository({
        'central.json': {
          checks: [
            {
              id: 'secrets',
              options: {
                files: 'not a list',
              },
              use: 'forbidden-file',
            },
          ],
        },
        'package.json': ROOT_MANIFEST,
        'workspace-checks.config.json': {
          checks: [],
          extend: './central.json',
        },
      });

      const file = path.join(root, 'workspace-checks.config.json');
      const failure = yield* Effect.flip(loadConfig([FORBIDDEN_FILE], file));

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, `The workspace-checks configuration ${path.join(root, 'central.json')} is invalid`);
      assert.deepStrictEqual(failure.files, [file, path.join(root, 'central.json')]);
    });
  });

  it.effect("keeps the central configuration's Checks, tightened by an entry with the same id, and adds the extending file's own", () => {
    return Effect.gen(function* () {
      const config = yield* loadedIn({
        'central.json': {
          checks: [
            {
              id: 'secrets',
              options: {
                files: ['.env'],
              },
              use: 'forbidden-file',
            },
            {
              id: 'keys',
              options: {
                files: ['id_rsa'],
              },
              use: 'forbidden-file',
            },
          ],
        },
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'secrets',
              options: {
                files: ['.env', '.npmrc'],
              },
              use: 'forbidden-file',
            },
            {
              id: 'dumps',
              options: {
                files: ['core'],
              },
              use: 'forbidden-file',
            },
          ],
          extend: './central.json',
        },
      });

      assert.deepStrictEqual(
        Array.map(config.checks, (check) => {
          return check.id;
        }),
        ['secrets', 'keys', 'dumps'],
      );
    });
  });

  it.effect('refuses an extending entry that loosens a central Check, or replaces it with another constructor or a Check written in code', () => {
    return Effect.gen(function* () {
      const central = {
        checks: [
          {
            id: 'secrets',
            options: {
              files: ['.env', '.npmrc'],
            },
            use: 'forbidden-file',
          },
        ],
      };

      const loosened = yield* Effect.flip(
        loadedIn({
          'central.json': central,
          'workspace-checks.config.json': {
            checks: [
              {
                id: 'secrets',
                options: {
                  files: ['.env'],
                },
                use: 'forbidden-file',
              },
            ],
            extend: './central.json',
          },
        }),
      );

      const replaced = yield* Effect.flip(
        loadedIn({
          'central.json': central,
          'workspace-checks.config.ts': "export default { checks: [{ id: 'secrets', run: () => undefined }], extend: './central.json' };\n",
        }),
      );

      assert.strictEqual(loosened._tag, 'ConfigLoosened');
      assert.include(loosened.message, 'Check secrets allows .npmrc again');
      assert.strictEqual(replaced._tag, 'ConfigLoosened');
      assert.include(replaced.message, 'Check secrets is replaced instead of tightened');
    });
  });

  it.effect("adds the entry of a constructor's defaultId to the root of the chain unless an entry of the root uses it", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryRepository({
        'central.json': {
          checks: [],
        },
        'package.json': ROOT_MANIFEST,
        'workspace-checks.config.json': {
          checks: [],
          extend: './central.json',
        },
      });

      const own = yield* temporaryRepository({
        'package.json': ROOT_MANIFEST,
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'my-licenses',
              use: 'license',
            },
          ],
        },
      });

      const extending = yield* loadConfig([LICENSE_BY_DEFAULT], path.join(root, 'workspace-checks.config.json'));
      const configured = yield* loadConfig([LICENSE_BY_DEFAULT], path.join(own, 'workspace-checks.config.json'));

      assert.deepStrictEqual(
        Array.map([extending, configured], (config) => {
          return Array.map(config.checks, (check) => {
            return check.id;
          });
        }),
        [['license'], ['my-licenses']],
      );
    });
  });
});
