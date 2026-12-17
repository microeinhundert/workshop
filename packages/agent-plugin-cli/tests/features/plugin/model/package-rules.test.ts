import { assert, describe, it } from '@effect/vitest';
import { Array, ByteSize, Effect } from 'effect';

import { chatgptPlatform } from '#src/features/chatgpt/model/chatgpt-platform.ts';
import { claudePlatform } from '#src/features/claude/model/claude-platform.ts';
import { packageDiagnostics } from '#src/features/plugin/model/package-rules.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { codesOf, messagesOf } from '#tests/helpers/check-snapshot.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The bytes of a file of the given size in mebibytes, plus the given extra bytes.
 */
const bytesOfSize = (mebibytes: number, extra = 0) => {
  return new Uint8Array(ByteSize.toNumberUnsafe(ByteSize.mebibytes(mebibytes)) + extra);
};

/**
 * The diagnostics of a snapshot packaged for ChatGPT, whose archive has limits.
 */
const archiveDiagnostics = (snapshot: PluginSnapshot) => {
  return packageDiagnostics(chatgptPlatform, snapshot);
};

/**
 * The codes of a snapshot's ChatGPT package diagnostics, in order.
 */
const archiveCodes = (snapshot: PluginSnapshot) => {
  return codesOf(archiveDiagnostics(snapshot));
};

/**
 * A snapshot of one file at a path.
 */
const fileAtPath = (path: string) => {
  return snapshotOf({
    [path]: 'x',
  });
};

/**
 * A snapshot of the given number of empty folders.
 */
const foldersSnapshot = (count: number): PluginSnapshot => {
  return {
    entries: Array.map(Array.range(1, count), (index) => {
      return {
        path: `folder${index}`,
        type: 'directory',
      };
    }),
  };
};

/**
 * A path of the given number of segments.
 */
const pathOfDepth = (segments: number) => {
  return Array.join(Array.replicate('dir', segments), '/');
};

describe('packageDiagnostics', () => {
  it.effect('accepts an ordinary plugin', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        'folder/inner.md': 'x',
        'outer.md': 'y',
      });

      assert.deepStrictEqual(archiveCodes(snapshot), []);
    });
  });

  it('refuses an empty archive', () => {
    assert.deepStrictEqual(
      archiveDiagnostics({
        entries: [],
      }),
      [
        {
          code: 'package_empty',
          file: '.',
          message: 'the plugin holds no files to package',
          severity: 'error',
        },
      ],
    );
  });

  it('refuses more than 5000 entries and accepts exactly 5000', () => {
    assert.deepStrictEqual(archiveCodes(foldersSnapshot(5000)), []);
    assert.deepStrictEqual(archiveCodes(foldersSnapshot(5001)), ['archive_too_many_entries']);
    assert.deepStrictEqual(messagesOf(archiveDiagnostics(foldersSnapshot(5001))), ['the plugin must hold at most 5000 entries, not 5001']);
  });

  it.effect('refuses a member over 100 MiB and accepts one of exactly 100 MiB', () => {
    return Effect.gen(function* () {
      const limit = yield* snapshotOf({
        big: bytesOfSize(100),
      });

      const over = yield* snapshotOf({
        big: bytesOfSize(100, 1),
      });

      assert.deepStrictEqual(archiveCodes(limit), []);
      assert.deepStrictEqual(archiveCodes(over), ['archive_member_too_large']);
      assert.deepStrictEqual(messagesOf(archiveDiagnostics(over)), ['must be 100 MiB or less']);
    });
  });

  it.effect('refuses more than 512 MiB of files in total', () => {
    return Effect.gen(function* () {
      const chunk = bytesOfSize(100);

      const snapshot = yield* snapshotOf({
        fifth: chunk,
        first: chunk,
        fourth: chunk,
        second: chunk,
        sixth: chunk,
        third: chunk,
      });

      assert.deepStrictEqual(archiveCodes(snapshot), ['archive_uncompressed_too_large']);
    });
  });

  it.effect('refuses paths with outer whitespace or a backslash', () => {
    return Effect.gen(function* () {
      const leading = yield* fileAtPath(' a.md');
      const trailing = yield* fileAtPath('a.md ');
      const backslash = yield* fileAtPath('a\\b.md');

      assert.deepStrictEqual(archiveCodes(leading), ['package_path_has_outer_whitespace']);
      assert.deepStrictEqual(archiveCodes(trailing), ['package_path_has_outer_whitespace']);
      assert.deepStrictEqual(archiveCodes(backslash), ['package_path_has_backslash']);
    });
  });

  it.effect('refuses a path of more than 20 segments and accepts one of 20', () => {
    return Effect.gen(function* () {
      const exact = yield* fileAtPath(pathOfDepth(20));
      const deep = yield* fileAtPath(pathOfDepth(21));

      assert.deepStrictEqual(archiveCodes(exact), []);
      assert.deepStrictEqual(archiveCodes(deep), ['archive_member_path_too_deep']);
    });
  });

  it.effect('refuses links and special files but not folders', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf(
        {
          'a.md': 'x',
        },
        [
          { path: 'link', type: 'symlink' },
          { path: 'pipe', type: 'other' },
          { path: 'folder', type: 'directory' },
        ],
      );

      assert.deepStrictEqual(archiveCodes(snapshot), ['package_symlink_refused', 'package_entry_type_unsupported']);
    });
  });

  it.effect('refuses paths that collide once case and Unicode are folded', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        'A.md': 'x',
        'a.md': 'y',
        'file.md': 'w',
        'ﬁle.md': 'z',
      });

      const diagnostics = archiveDiagnostics(snapshot);

      assert.deepStrictEqual(codesOf(diagnostics), ['package_path_collision', 'package_path_collision']);
      assert.deepStrictEqual(
        Array.map(diagnostics, (diagnostic) => {
          return diagnostic.file;
        }),
        ['a.md', 'ﬁle.md'],
      );
    });
  });

  it.effect('follows a symbolic link for Claude Code with a warning instead of refusing it', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf(
        {
          'a.md': 'x',
        },
        [{ path: 'link', type: 'symlink' }],
      );

      const diagnostics = packageDiagnostics(claudePlatform, snapshot);

      assert.deepStrictEqual(codesOf(diagnostics), ['package_symlink_unchecked']);
      assert.deepStrictEqual(
        Array.map(diagnostics, (diagnostic) => {
          return diagnostic.severity;
        }),
        ['warning'],
      );
    });
  });

  it.effect('holds Claude Code, which installs a folder, to no archive limit', () => {
    return Effect.gen(function* () {
      const deep = yield* fileAtPath(pathOfDepth(21));

      assert.deepStrictEqual(codesOf(packageDiagnostics(claudePlatform, deep)), []);
      assert.deepStrictEqual(codesOf(packageDiagnostics(claudePlatform, foldersSnapshot(5001))), []);
    });
  });

  it('refuses an empty package for Claude Code too', () => {
    assert.deepStrictEqual(
      codesOf(
        packageDiagnostics(claudePlatform, {
          entries: [],
        }),
      ),
      ['package_empty'],
    );
  });
});
