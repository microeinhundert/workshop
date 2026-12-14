import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Option, type Schema, Struct } from 'effect';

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
})('Plugin validation of the presentation', (it) => {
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
        '.codex-plugin/plugin.json': Struct.assign(IDENTITY, PRESENTATION),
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
});
