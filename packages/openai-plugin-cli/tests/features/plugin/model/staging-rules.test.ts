import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Result } from 'effect';

import type { FileEntry } from '#src/features/plugin/model/plugin-snapshot.ts';
import { requireStagedFiles } from '#src/features/plugin/model/staging-rules.ts';
import type { ValidationFailed } from '#src/shared/model/validation-failures.ts';
import { mcpPluginSnapshot, snapshotOf, withoutFile } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The paths a staging gives, or the message it fails with.
 */
const outcomeOf = (result: Result.Result<readonly FileEntry[], ValidationFailed>) => {
  return Result.match(result, {
    onFailure: (error) => {
      return error.message;
    },
    onSuccess: (files) => {
      return Array.map(files, (file) => {
        return file.path;
      });
    },
  });
};

describe('requireStagedFiles', () => {
  it.effect('stages every regular file in path order', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot();

      assert.deepStrictEqual(outcomeOf(requireStagedFiles(snapshot)), ['mcp.json', 'plugin.json', 'skills/example/SKILL.md', 'skills/example/references/work.md']);
    });
  });

  it.effect('accepts a compatibility manifest alone', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        '.codex-plugin/plugin.json': {},
      });

      assert.deepStrictEqual(outcomeOf(requireStagedFiles(snapshot)), ['.codex-plugin/plugin.json']);
    });
  });

  it.effect('refuses a symbolic link', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf(
        {
          'plugin.json': {},
        },
        [{ path: 'link', type: 'symlink' }],
      );

      assert.strictEqual(outcomeOf(requireStagedFiles(snapshot)), 'The plugin must not contain symbolic links: link');
    });
  });

  it.effect('refuses a special file', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf(
        {
          'plugin.json': {},
        },
        [{ path: 'pipe', type: 'other' }],
      );

      assert.strictEqual(outcomeOf(requireStagedFiles(snapshot)), 'The plugin must hold only files and folders: pipe');
    });
  });

  it.effect('refuses a package without a manifest', () => {
    return Effect.gen(function* () {
      const snapshot = yield* mcpPluginSnapshot();

      assert.strictEqual(outcomeOf(requireStagedFiles(withoutFile(snapshot, 'plugin.json'))), 'The plugin must hold plugin.json or .codex-plugin/plugin.json');
    });
  });
});
