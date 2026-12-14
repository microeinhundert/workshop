import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path } from 'effect';

import { validatePlugin } from '#src/features/plugin/lib/plugin-validation.ts';
import { pluginFixture } from '#tests/helpers/plugin-fixture.ts';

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
