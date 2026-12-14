import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path, type Schema } from 'effect';

import { validatePlugin } from '#src/features/plugin/lib/plugin-validation.ts';
import { pluginFixture } from '#tests/helpers/plugin-fixture.ts';

/**
 * The identity both manifests of the fixture plugin state.
 */
const IDENTITY = {
  name: 'example',
  version: '1.0.0',
};

/**
 * What both manifests say of how the plugin is presented.
 */
const PRESENTATION = {
  author: {
    name: 'App developer',
  },
  description: 'An example plugin',
  interface: {
    displayName: 'Example',
    websiteURL: 'https://example.test',
  },
};

/**
 * The primary manifest, which holds the interface below its OpenAI extension.
 */
const PRIMARY_MANIFEST = {
  ...IDENTITY,
  author: PRESENTATION.author,
  description: PRESENTATION.description,
  extensions: {
    'com.openai': {
      apps: './.app.json',
      interface: PRESENTATION.interface,
    },
  },
};

/**
 * A field of the presentation the Codex manifest states otherwise, and how the failure names it.
 */
interface PresentationCase {
  readonly codex: {
    readonly [Key in string]: Schema.Json;
  };
  readonly field: string;
}

layer(NodeServices.layer, {
  buildPerTest: true,
})('Plugin validation', (it) => {
  it.effect('validates a bound plugin and ignores installed dependency JSON', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'node_modules/broken/package.json': '{invalid',
      });

      const identity = yield* validatePlugin(root, Option.none());
      assert.deepStrictEqual(identity, {
        appId: 'app_example',
        name: 'example',
        version: '1.0.0',
      });
    });
  });

  it.effect('requires matching manifest versions and names', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '.codex-plugin/plugin.json': {
          name: 'different',
          version: '2.0.0',
        },
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.strictEqual(failure.message, 'plugin.json (example) and .codex-plugin/plugin.json (different) disagree on the name');
    });
  });

  it.effect.each<PresentationCase>([
    {
      codex: {
        description: 'Another description',
      },
      field: 'description',
    },
    {
      codex: {
        author: {
          name: 'Somebody else',
        },
      },
      field: 'author',
    },
    {
      codex: {
        interface: {
          ...PRESENTATION.interface,
          displayName: 'Another name',
        },
      },
      field: 'interface (displayName)',
    },
    {
      codex: {
        interface: {
          displayName: PRESENTATION.interface.displayName,
        },
      },
      field: 'interface (websiteURL)',
    },
  ])('requires both manifests to agree on the $field', ({ codex, field }) => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '.codex-plugin/plugin.json': {
          ...IDENTITY,
          ...PRESENTATION,
          ...codex,
        },
        'plugin.json': PRIMARY_MANIFEST,
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));

      assert.strictEqual(failure.message, `plugin.json and .codex-plugin/plugin.json disagree on the ${field}`);
    });
  });

  it.effect('accepts manifests that state the same presentation, each at its own place and in its own key order', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '.codex-plugin/plugin.json': {
          ...IDENTITY,
          author: PRESENTATION.author,
          description: PRESENTATION.description,
          interface: {
            displayName: PRESENTATION.interface.displayName,
            websiteURL: PRESENTATION.interface.websiteURL,
          },
          skills: './skills',
        },
        'plugin.json': PRIMARY_MANIFEST,
      });

      const identity = yield* validatePlugin(root, Option.none());

      assert.strictEqual(identity.name, 'example');
    });
  });

  it.effect('reads the interface of the Codex manifest at its top only', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '.codex-plugin/plugin.json': PRIMARY_MANIFEST,
        'plugin.json': PRIMARY_MANIFEST,
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));

      assert.strictEqual(failure.message, 'plugin.json and .codex-plugin/plugin.json disagree on the interface (displayName, websiteURL)');
    });
  });

  it.effect('reads the interface of the primary manifest below its OpenAI extension only', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '.codex-plugin/plugin.json': {
          ...IDENTITY,
          ...PRESENTATION,
        },
        'plugin.json': {
          ...PRIMARY_MANIFEST,
          extensions: {
            'com.openai': {
              interface: {
                ...PRESENTATION.interface,
                displayName: 'Another name',
              },
            },
          },
          interface: PRESENTATION.interface,
        },
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));

      assert.strictEqual(failure.message, 'plugin.json and .codex-plugin/plugin.json disagree on the interface (displayName)');
    });
  });

  it.effect.each([
    {
      disagreement: Option.none<string>(),
      restated: ['compose', 'library'],
    },
    {
      disagreement: Option.some('plugin.json and .codex-plugin/plugin.json disagree on the interface (capabilities)'),
      restated: ['compose'],
    },
  ])('compares a list in the interface by its items ($restated)', ({ disagreement, restated }) => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '.codex-plugin/plugin.json': {
          ...IDENTITY,
          interface: {
            capabilities: restated,
            screenshots: {
              wide: ['a.png'],
            },
          },
        },
        'plugin.json': {
          ...IDENTITY,
          extensions: {
            'com.openai': {
              interface: {
                capabilities: ['compose', 'library'],
                screenshots: {
                  wide: ['a.png'],
                },
              },
            },
          },
        },
      });

      const failure = yield* validatePlugin(root, Option.none()).pipe(
        Effect.flip,
        Effect.map((failed) => {
          return failed.message;
        }),
        Effect.option,
      );

      assert.deepStrictEqual(failure, disagreement);
    });
  });

  it.effect('names the field of a manifest that has the wrong type', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'plugin.json': {
          description: 5,
          name: 'example',
          version: '1.0.0',
        },
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));

      assert.include(failure.message, 'plugin.json is not a valid manifest: ');
      assert.include(failure.message, 'description');
    });
  });

  it.effect('requires an App binding for the exact plugin name', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '.app.json': {
          apps: {
            other: {
              id: 'app_other',
            },
          },
        },
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.include(failure.message, '.app.json binds no app for example');
    });
  });

  it.effect('rejects malformed JSON outside the manifests', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'config/broken.json': '{invalid',
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.include(failure.message, 'config/broken.json is not valid JSON');
    });
  });

  it.effect('validates every skill directory', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'skills/another/SKILL.md': '---\nname: wrong\ndescription: Another skill\n---',
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.include(failure.message, 'must declare name: another');
    });
  });

  it.effect('rejects an empty skills directory', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* fileSystem.remove(path.join(root, 'skills/example'), {
        recursive: true,
      });
      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.include(failure.message, 'at least one skill directory');
    });
  });

  it.effect('reports a missing manifest as a validation failure', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* fileSystem.remove(path.join(root, 'plugin.json'));
      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'Could not validate plugin');
    });
  });

  it.effect('names a manifest that lacks its identity fields', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '.codex-plugin/plugin.json': {
          name: 'example',
        },
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.include(failure.message, '.codex-plugin/plugin.json is not a valid manifest: ');
      assert.include(failure.message, 'version');
    });
  });

  it.effect('rejects a catalog skill that names no skill directory', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const failure = yield* Effect.flip(validatePlugin(root, Option.some('missing')));
      assert.strictEqual(failure.message, '--catalog-skill names no skill directory: missing');
    });
  });

  it.effect('holds only the named catalog skill to the stage catalog', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const failure = yield* Effect.flip(validatePlugin(root, Option.some('example')));
      assert.strictEqual(failure.message, 'example/SKILL.md must defer to compose_stage_catalog');
    });
  });
});
