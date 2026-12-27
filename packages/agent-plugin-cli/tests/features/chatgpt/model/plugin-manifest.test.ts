import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { checkManifest, type PluginManifest } from '#src/features/chatgpt/model/plugin-manifest.ts';
import type { ManifestCheck } from '#src/features/plugin/model/platform.ts';
import { expectManifest, expectSnapshot } from '#tests/helpers/chatgpt-interface.ts';
import { MCP_PLUGIN_FILES, PLUGIN_FILES } from '#tests/helpers/plugin-fixture.ts';
import { mcpPluginSnapshot, pluginSnapshot, snapshotOf, withoutFile } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The codes of a manifest check's diagnostics.
 */
const codesOf = (check: ManifestCheck<PluginManifest>) => {
  return Array.map(check.diagnostics, (diagnostic) => {
    return diagnostic.code;
  });
};

describe('Plugin manifest', () => {
  describe('checkManifest layouts', () => {
    it.effect('reads the portable manifest of a bound plugin', () => {
      return Effect.gen(function* () {
        const snapshot = yield* pluginSnapshot();
        const check = checkManifest(snapshot);
        const manifest = Option.getOrThrow(check.manifest);

        assert.deepStrictEqual(check.diagnostics, []);
        assert.strictEqual(manifest.layout, 'portable');
        assert.strictEqual(manifest.file, 'plugin.json');
        assert.deepStrictEqual(manifest.name, Option.some('example'));
        assert.deepStrictEqual(manifest.version, Option.some('1.0.0'));
      });
    });

    it.effect('reads a codex manifest when there is no portable one', () => {
      return Effect.gen(function* () {
        const bound = yield* pluginSnapshot();
        const check = checkManifest(withoutFile(bound, 'plugin.json'));
        const manifest = Option.getOrThrow(check.manifest);

        assert.deepStrictEqual(check.diagnostics, []);
        assert.strictEqual(manifest.layout, 'codex');
        assert.strictEqual(manifest.file, '.codex-plugin/plugin.json');
        assert.strictEqual(manifest.openai, manifest.json);
      });
    });

    it.effect('reports a plugin with no manifest', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          'skills/a/SKILL.md': 'x',
        });

        const check = checkManifest(snapshot);

        assert.deepStrictEqual(codesOf(check), ['plugin_manifest_missing']);
        assert.isTrue(Option.isNone(check.manifest));
      });
    });

    it.effect('reports a codex folder that is a file, without a portable manifest', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          '.codex-plugin': 'not a folder',
        });

        const check = checkManifest(snapshot);

        assert.deepStrictEqual(codesOf(check), ['codex_manifest_parent_not_directory']);
        assert.isTrue(Option.isNone(check.manifest));
      });
    });

    it.effect('reports a codex manifest that is no regular file', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({}, [
          { path: '.codex-plugin', type: 'directory' },
          { path: '.codex-plugin/plugin.json', type: 'symlink' },
        ]);

        assert.deepStrictEqual(codesOf(checkManifest(snapshot)), ['codex_manifest_path_not_file']);
      });
    });

    it.effect('reports the placement problem beside a portable manifest and skips the agreement check', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          ...MCP_PLUGIN_FILES,
          '.codex-plugin': 'not a folder',
        });

        const check = checkManifest(snapshot);

        assert.include(codesOf(check), 'codex_manifest_parent_not_directory');
        assert.notInclude(codesOf(check), 'codex_manifest_mismatch');
        assert.isTrue(Option.isSome(check.manifest));
      });
    });
  });

  describe('checkManifest portable fields', () => {
    it.effect('requires the portable schema', () => {
      return Effect.gen(function* () {
        yield* expectManifest({
          expected: ['plugin_schema_invalid'],
          fields: {
            $schema: null,
          },
        });
        yield* expectManifest({
          expected: ['plugin_schema_invalid'],
          fields: {
            $schema: 'https://example.com/schema.json',
          },
        });
        yield* expectManifest({
          fields: {},
          unexpected: ['plugin_schema_invalid'],
        });
      });
    });

    it.effect('reports each field the portable schema does not define', () => {
      return Effect.gen(function* () {
        const snapshot = yield* mcpPluginSnapshot({
          'plugin.json': {
            ...MCP_PLUGIN_FILES['plugin.json'],
            apps: './.app.json',
            interface: {},
          },
        });

        const unsupported = Array.filter(codesOf(checkManifest(snapshot)), (code) => {
          return code === 'plugin_field_unsupported';
        });

        assert.strictEqual(unsupported.length, 2);
      });
    });

    it.effect('requires extensions and its OpenAI entry to be objects', () => {
      return Effect.gen(function* () {
        yield* expectManifest({
          expected: ['plugin_extensions_wrong_type'],
          fields: {
            extensions: 'x',
          },
        });
        yield* expectManifest({
          expected: ['plugin_openai_extension_wrong_type'],
          fields: {
            extensions: {
              'com.openai': [],
            },
          },
        });
        yield* expectManifest({
          fields: {
            extensions: {},
          },
          unexpected: ['plugin_openai_extension_wrong_type', 'plugin_extensions_wrong_type'],
        });
      });
    });

    it.effect('reports a manifest that is not a regular file', () => {
      return Effect.gen(function* () {
        const snapshot = snapshotOf({}, [{ path: 'plugin.json', type: 'directory' }]);

        yield* expectSnapshot({
          expected: ['plugin_manifest_not_file'],
          snapshot,
        });
      });
    });

    it.effect('reports a manifest that is no UTF-8, no JSON or no object', () => {
      return Effect.gen(function* () {
        yield* expectSnapshot({
          expected: ['plugin_manifest_unreadable'],
          snapshot: mcpPluginSnapshot({
            'plugin.json': new Uint8Array([0xff, 0xfe, 0xfd]),
          }),
        });
        yield* expectSnapshot({
          expected: ['plugin_manifest_json_malformed'],
          snapshot: mcpPluginSnapshot({
            'plugin.json': '{nope',
          }),
        });
        yield* expectSnapshot({
          expected: ['plugin_manifest_root_not_object'],
          snapshot: mcpPluginSnapshot({
            'plugin.json': '[]',
          }),
        });
      });
    });
  });

  describe('checkManifest codex agreement', () => {
    it.effect('accepts a codex manifest of the same name and version', () => {
      return expectSnapshot({
        snapshot: pluginSnapshot(),
        unexpected: ['codex_manifest_mismatch'],
      });
    });

    it.effect('reports a codex manifest of another version or name', () => {
      return Effect.gen(function* () {
        yield* expectSnapshot({
          expected: ['codex_manifest_mismatch'],
          snapshot: pluginSnapshot({
            '.codex-plugin/plugin.json': {
              ...PLUGIN_FILES['.codex-plugin/plugin.json'],
              version: '2.0.0',
            },
          }),
        });
        yield* expectSnapshot({
          expected: ['codex_manifest_mismatch'],
          snapshot: pluginSnapshot({
            '.codex-plugin/plugin.json': {
              ...PLUGIN_FILES['.codex-plugin/plugin.json'],
              name: 'other',
            },
          }),
        });
      });
    });

    it.effect('reports an unreadable codex manifest beside a portable one', () => {
      return expectSnapshot({
        expected: ['plugin_manifest_json_malformed'],
        snapshot: pluginSnapshot({
          '.codex-plugin/plugin.json': '{nope',
        }),
      });
    });
  });
});
