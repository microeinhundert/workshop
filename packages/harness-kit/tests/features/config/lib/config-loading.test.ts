import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Path } from 'effect';

import { configPolicies } from '#src/features/config/lib/config-loading.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * A configuration with one stand-in command guard.
 */
const GUARD_CONFIG = {
  policies: [
    {
      id: 'guard',
      options: {
        deny: ['git push'],
      },
      use: 'deny-commands',
    },
  ],
};

/**
 * A TypeScript configuration, with types Node strips, holding one stand-in notice.
 */
const TYPED_CONFIG = unindent`
  type Entry = { readonly id: string; readonly options: { readonly text: string }; readonly use: string };
  const notice: Entry = { id: 'notice', options: { text: 'Hello' }, use: 'notice' };
  export default { policies: [notice] };
`;

/**
 * The ids of the Policies of the configuration at the given path.
 */
const policyIds = (configFile: string) => {
  return Effect.map(
    configPolicies(STAND_IN_CONSTRUCTORS, configFile),
    Array.map((policy) => {
      return policy.id;
    }),
  );
};

layer(NodeServices.layer)('Config loading', (it) => {
  it.effect('loads a JSON configuration', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': GUARD_CONFIG,
      });

      const ids = yield* policyIds(path.join(root, 'harness.config.json'));

      assert.deepStrictEqual(ids, ['guard']);
    });
  });

  it.effect('loads a TypeScript configuration with its types stripped', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.ts': TYPED_CONFIG,
      });

      const ids = yield* policyIds(path.join(root, 'harness.config.ts'));

      assert.deepStrictEqual(ids, ['notice']);
    });
  });

  it.effect('refuses a configuration with a key it does not know', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          polices: [],
          policies: [],
        },
      });

      const failure = yield* policyIds(path.join(root, 'harness.config.json')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, 'polices');
    });
  });

  it.effect('refuses an entry that names no constructor of the kit', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [
            {
              id: 'guard',
              use: 'kubectl',
            },
          ],
        },
      });

      const failure = yield* policyIds(path.join(root, 'harness.config.json')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, 'kubectl, which is not a Policy constructor of harness-kit (it has deny-commands, notice, throwing, working-folder, project-notice, tracker-account, tracker-writer)');
    });
  });

  it.effect('refuses an entry whose options its constructor cannot decode', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [
            {
              id: 'notice',
              options: {
                text: 3,
              },
              use: 'notice',
            },
          ],
        },
      });

      const failure = yield* policyIds(path.join(root, 'harness.config.json')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, 'the options of notice do not decode');
    });
  });

  it.effect('refuses an option its constructor does not know, naming it, so a misspelt option never loosens a Policy', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [
            {
              id: 'notice',
              options: {
                text: 'Mind the freeze.',
                txet: 'Mind the freeze.',
              },
              use: 'notice',
            },
          ],
        },
      });

      const failure = yield* policyIds(path.join(root, 'harness.config.json')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigInvalid');
      assert.include(failure.message, 'the options of notice do not decode');
      assert.include(failure.message, 'txet');
    });
  });

  it.effect('refuses a Policy id listed twice, even after a preset, and says to map over or filter the preset instead', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [...GUARD_CONFIG.policies, ...GUARD_CONFIG.policies],
        },
      });

      const failure = yield* policyIds(path.join(root, 'harness.config.json')).pipe(Effect.flip);

      assert.include(failure.message, 'the Policy id guard is listed twice');
      assert.include(failure.message, 'map over the preset or filter the entry out');
    });
  });

  it.effect('reports a JSON configuration that is not JSON as unloadable', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': '{ "policies": [',
      });

      const failure = yield* policyIds(path.join(root, 'harness.config.json')).pipe(Effect.flip);

      assert.deepStrictEqual([failure._tag, failure.files], ['ConfigUnloadable', [path.join(root, 'harness.config.json')]]);
    });
  });

  it.effect('reports a configuration module that throws as unloadable, with its error', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.ts': "throw new Error('no policies today');\n",
      });

      const failure = yield* policyIds(path.join(root, 'harness.config.ts')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigUnloadable');
      assert.include(failure.message, 'no policies today');
    });
  });

  it.effect('reports a configuration module without a default export as unloadable', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.ts': 'export const config = { policies: [] };\n',
      });

      const failure = yield* policyIds(path.join(root, 'harness.config.ts')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigUnloadable');
      assert.include(failure.message, 'it has no default export');
    });
  });

  it.effect('reports a configuration that cannot be read as unloadable', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json/inside': 'a folder, not a file',
      });

      const failure = yield* policyIds(path.join(root, 'harness.config.json')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigUnloadable');
    });
  });
});
