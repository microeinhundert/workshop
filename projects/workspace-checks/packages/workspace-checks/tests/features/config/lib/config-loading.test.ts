import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CONFIG_LOAD_DEADLINE } from '@microeinhundert/kit-foundation';
import { forkUntilSleeping, HANGING_MODULE, moduleStarted } from '@microeinhundert/test-kit';
import { Array, Effect, Fiber, Option, Path, Predicate } from 'effect';
import { TestClock } from 'effect/testing';

import { configPath } from '#src/features/config/lib/config-discovery.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { checkConstructor } from '#src/features/config/model/check-constructor.ts';
import { NoOptionsSchema } from '#src/features/config/model/no-options.ts';
import { type FileTree, temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';
import { loadedAt, loadedIn, ROOT_MANIFEST } from '#tests/helpers/loaded-config.ts';

/**
 * A constructor whose `make` throws, as a broken custom constructor does while the configuration loads.
 */
const THROWING = checkConstructor({
  make: () => {
    throw new TypeError('the constructor is broken');
  },
  name: 'throwing',
  options: NoOptionsSchema,
});

/**
 * The tag of the failure loading a configuration of a repository with the given files fails with.
 */
const failureTagIn = (files: FileTree, config: Option.Option<string> = Option.none()) => {
  return Effect.map(Effect.flip(loadedIn(files, config)), (failure) => {
    return failure._tag;
  });
};

layer(NodeServices.layer)('Config loading', (it) => {
  it.effect('finds and decodes workspace-checks.config.json at the repository root', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryRepository({
        'package.json': ROOT_MANIFEST,
        'workspace-checks.config.json': {
          baseline: 'checks/baseline.json',
          checks: [],
        },
      });

      const file = yield* configPath({
        config: Option.none(),
        root: Option.some(root),
      });

      const config = yield* loadConfig([], file);

      assert.strictEqual(file, path.join(root, 'workspace-checks.config.json'));
      assert.deepStrictEqual(config.files, [file]);
      assert.deepStrictEqual(config.baseline, Option.some(path.join(root, 'checks/baseline.json')));
    });
  });

  it.effect("finds workspace-checks.config.ts and decodes its default export, defaulting every field to this repository's layout", () => {
    return Effect.gen(function* () {
      const config = yield* loadedIn({
        'workspace-checks.config.ts': 'export default { checks: [] };\n',
      });

      assert.deepStrictEqual(config.description, {
        layout: {
          projects: {
            folder: 'projects',
            globs: ['apps/*', 'packages/*'],
          },
          shared: ['apps/*', 'packages/*'],
        },
        names: {
          consumptionPoints: [],
          retired: [],
        },
        projectFiles: {
          glossary: {
            file: 'GLOSSARY.md',
            map: 'GLOSSARY-MAP.md',
          },
          required: ['README.md', 'AGENTS.md'],
        },
      });

      assert.deepStrictEqual(config.baseline, Option.none());
    });
  });

  it.effect('fails with the failures of the configuration for a file it cannot use', () => {
    return Effect.gen(function* () {
      const both = yield* failureTagIn({
        'workspace-checks.config.json': {
          checks: [],
        },
        'workspace-checks.config.ts': 'export default { checks: [] };\n',
      });

      const neither = yield* failureTagIn({});

      const missingFlagged = yield* failureTagIn(
        {
          'workspace-checks.config.json': {
            checks: [],
          },
        },
        Option.some('elsewhere.config.json'),
      );

      const throwing = yield* failureTagIn({
        'workspace-checks.config.ts': "throw new TypeError('broken');\n",
      });

      const unknownKey = yield* failureTagIn({
        'workspace-checks.config.json': {
          checks: [],
          layuot: {},
        },
      });

      assert.deepStrictEqual([both, neither, missingFlagged, throwing, unknownKey], ['ConfigInvalid', 'ConfigNotFound', 'ConfigNotFound', 'ConfigUnloadable', 'ConfigInvalid']);
    });
  });

  it.effect('loads the file --config names instead of the one at the root', () => {
    return Effect.gen(function* () {
      const config = yield* loadedIn(
        {
          'checks/strict.json': {
            checks: [
              {
                id: 'secrets',
                use: 'forbidden-file',
              },
            ],
          },
          'workspace-checks.config.json': {
            checks: [],
          },
        },
        Option.some('checks/strict.json'),
      );

      assert.deepStrictEqual(
        Array.map(config.checks, (check) => {
          return check.id;
        }),
        ['secrets'],
      );
    });
  });

  it.effect('fails as ConfigUnloadable, with a fix, when the configuration does not finish loading within the deadline', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': ROOT_MANIFEST,
        'workspace-checks.config.ts': HANGING_MODULE,
      });

      const fiber = yield* forkUntilSleeping(loadedAt(root), CONFIG_LOAD_DEADLINE);

      yield* moduleStarted(root);
      yield* TestClock.adjust(CONFIG_LOAD_DEADLINE);
      const failure = yield* fiber.pipe(Fiber.join, Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigUnloadable');
      assert.match(failure.message, /^The workspace-checks configuration .+\/workspace-checks\.config\.ts could not be loaded: it did not load within 5s\.$/u);
      assert.match(Predicate.hasProperty(failure, 'fix') ? failure.fix : '', /^Make .+\/workspace-checks\.config\.ts and the modules it imports load without throwing or waiting, then run `workspace-checks config check` until it passes\.$/u);
    });
  });

  it.effect('fails as ConfigUnloadable, with a fix, when loading dies, as when a constructor throws while it builds its Check', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryRepository({
        'package.json': ROOT_MANIFEST,
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'thrown',
              use: 'throwing',
            },
          ],
        },
      });

      const failure = yield* Effect.flip(loadConfig([THROWING], path.join(root, 'workspace-checks.config.json')));

      assert.strictEqual(failure._tag, 'ConfigUnloadable');
      assert.match(failure.message, /^The workspace-checks configuration .+\/workspace-checks\.config\.json could not be loaded: .*the constructor is broken.*\.$/u);
      assert.include(Predicate.hasProperty(failure, 'fix') ? failure.fix : '', 'load without throwing or waiting');
    });
  });

  it.effect('refuses a hint naming a placeholder it does not fill, naming the entry, the placeholder and the ones it fills', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        loadedIn({
          'workspace-checks.config.json': {
            checks: [
              {
                hint: 'Move {subject} out of {folder} and {path}.',
                id: 'secrets',
                use: 'forbidden-file',
              },
            ],
          },
        }),
      );

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, 'is invalid: the hint of secrets names {folder}, {path}, which forbidden-file does not fill (it fills {config}, {entry}, {fix}, {subject}).');
    });
  });

  it.effect('refuses an entry of an unknown constructor, options its constructor does not decode and an id listed twice', () => {
    return Effect.gen(function* () {
      const unknownUse = yield* Effect.flip(
        loadedIn({
          'workspace-checks.config.json': {
            checks: [
              {
                id: 'links',
                use: 'broken-link',
              },
            ],
          },
        }),
      );

      const invalidOptions = yield* Effect.flip(
        loadedIn({
          'workspace-checks.config.json': {
            checks: [
              {
                id: 'secrets',
                options: {
                  files: '.env',
                },
                use: 'forbidden-file',
              },
            ],
          },
        }),
      );

      const repeatedId = yield* Effect.flip(
        loadedIn({
          'workspace-checks.config.json': {
            checks: [
              {
                id: 'secrets',
                use: 'forbidden-file',
              },
              {
                id: 'secrets',
                use: 'forbidden-file',
              },
            ],
          },
        }),
      );

      assert.include(unknownUse.message, 'the entry links uses broken-link, which is not a Check constructor of workspace-checks (it has forbidden-file)');
      assert.include(invalidOptions.message, 'the options of secrets do not decode');
      assert.include(repeatedId.message, 'the Check id secrets is listed twice');

      assert.deepStrictEqual(
        Array.map([unknownUse, invalidOptions, repeatedId], (failure) => {
          return failure._tag;
        }),
        ['ConfigInvalid', 'ConfigInvalid', 'ConfigInvalid'],
      );
    });
  });
});
