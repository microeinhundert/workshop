import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path } from 'effect';

import { catalogOf, validatePlugin } from '#src/features/plugin/lib/plugin-validation.ts';
import { mcpPluginFixture, pluginFixture } from '#tests/helpers/plugin-fixture.ts';

/**
 * A catalog that holds the fixture's skill to a tool it does not name.
 */
const CATALOG = Option.some({
  skill: 'example',
  tool: 'stage_catalog',
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('Plugin validation', (it) => {
  it.effect('validates a bound plugin and ignores installed dependency JSON', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'node_modules/broken/package.json': '{invalid',
      });

      const identity = yield* validatePlugin(root, Option.none());
      assert.strictEqual(Option.getOrUndefined(identity.appId), 'app_example');
      assert.deepStrictEqual(identity.mcpServers, []);
      assert.strictEqual(identity.name, 'example');
      assert.strictEqual(identity.version, '1.0.0');
    });
  });

  it.effect('validates a portable plugin that connects an MCP server without a compatibility manifest', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture();
      const identity = yield* validatePlugin(root, Option.none());
      assert.deepStrictEqual(identity, {
        appId: Option.none(),
        mcpServers: ['images'],
        name: 'example',
        version: '1.0.0',
      });
    });
  });

  it.effect('names both connections of a plugin that binds an app and declares MCP servers', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'mcp.json': {
          mcpServers: {
            images: {
              url: 'https://mcp.example.com',
            },
          },
        },
      });

      const identity = yield* validatePlugin(root, Option.none());
      assert.deepStrictEqual(identity.mcpServers, ['images']);
      assert.strictEqual(Option.getOrUndefined(identity.appId), 'app_example');
    });
  });

  it.effect('requires a connection', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture();
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* fileSystem.remove(path.join(root, 'mcp.json'));
      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.strictEqual(failure.message, 'The plugin connects nothing: bind an app in .app.json or declare an MCP server in mcp.json');
    });
  });

  it.effect('requires at least one declared MCP server', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture({
        'mcp.json': {
          mcpServers: {},
        },
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.strictEqual(failure.message, 'mcp.json is invalid: declare at least one MCP server\n  at ["mcpServers"]');
    });
  });

  it.effect('requires every MCP server to be reached over HTTPS', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture({
        'mcp.json': {
          mcpServers: {
            images: {
              url: 'https://mcp.example.com',
            },
            local: {
              url: 'http://localhost:8787',
            },
          },
        },
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.strictEqual(failure.message, 'mcp.json is invalid: every MCP server must be reached over https\n  at ["mcpServers"]["local"]["url"]');
    });
  });

  it.effect('requires a url for every declared MCP server', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture({
        'mcp.json': {
          mcpServers: {
            images: {
              command: 'images-server',
            },
          },
        },
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.strictEqual(failure.message, 'mcp.json is invalid: Missing key\n  at ["mcpServers"]["images"]["url"]');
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

  it.effect('requires a compatibility manifest to restate the version', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture({
        '.codex-plugin/plugin.json': {
          name: 'example',
          version: '2.0.0',
        },
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.strictEqual(failure.message, 'plugin.json (1.0.0) and .codex-plugin/plugin.json (2.0.0) disagree on the version');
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

  it.effect('requires a nonempty id for every bound app', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        '.app.json': {
          apps: {
            example: {
              id: '',
            },
          },
        },
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.match(failure.message, /^\.app\.json requires a nonempty id for every bound app: .+\n {2}at \["apps"\]\["example"\]\["id"\]$/v);
    });
  });

  it.effect('rejects malformed JSON outside the manifests', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'config/broken.json': '{invalid',
      });

      const failure = yield* Effect.flip(validatePlugin(root, Option.none()));
      assert.match(failure.message, /config\/broken\.json is not valid JSON: \S/v);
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
      assert.match(failure.message, /^\.codex-plugin\/plugin\.json requires a nonempty name and version: .+\n {2}at \["version"\]$/v);
    });
  });

  it.effect('rejects a catalog skill that names no skill directory', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();

      const failure = yield* Effect.flip(
        validatePlugin(
          root,
          Option.some({
            skill: 'missing',
            tool: 'stage_catalog',
          }),
        ),
      );

      assert.strictEqual(failure.message, '--catalog-skill names no skill directory: missing');
    });
  });

  it.effect('holds only the named catalog skill to its catalog tool', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'skills/another/SKILL.md': '---\nname: another\ndescription: Another skill\n---',
      });

      const failure = yield* Effect.flip(validatePlugin(root, CATALOG));
      assert.strictEqual(failure.message, 'example/SKILL.md must defer to stage_catalog');
    });
  });

  it.effect('names a catalog only from both of its flags', () => {
    return Effect.gen(function* () {
      const both = yield* catalogOf(Option.some('example'), Option.some('stage_catalog'));
      const neither = yield* catalogOf(Option.none(), Option.none());
      const skillOnly = yield* Effect.flip(catalogOf(Option.some('example'), Option.none()));
      const toolOnly = yield* Effect.flip(catalogOf(Option.none(), Option.some('stage_catalog')));

      assert.deepStrictEqual(both, CATALOG);
      assert.isTrue(Option.isNone(neither));
      assert.strictEqual(skillOnly.message, '--catalog-skill and --catalog-tool name a catalog together: give both or neither');
      assert.strictEqual(toolOnly.message, skillOnly.message);
    });
  });
});
