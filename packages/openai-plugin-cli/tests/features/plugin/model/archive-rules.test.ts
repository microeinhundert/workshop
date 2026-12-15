import { assert, describe, it } from '@effect/vitest';
import { Array, ByteSize, Effect } from 'effect';

import { archiveDiagnostics } from '#src/features/plugin/model/archive-rules.ts';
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
 * The codes of a snapshot's archive diagnostics, in order.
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

describe('archiveDiagnostics', () => {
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
          code: 'archive_empty',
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

      assert.deepStrictEqual(archiveCodes(leading), ['archive_member_path_has_outer_whitespace']);
      assert.deepStrictEqual(archiveCodes(trailing), ['archive_member_path_has_outer_whitespace']);
      assert.deepStrictEqual(archiveCodes(backslash), ['archive_member_path_has_backslash']);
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

      assert.deepStrictEqual(archiveCodes(snapshot), ['archive_member_type_unsupported', 'archive_member_type_unsupported']);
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

      assert.deepStrictEqual(codesOf(diagnostics), ['archive_member_path_normalization_collision', 'archive_member_path_normalization_collision']);
      assert.deepStrictEqual(
        Array.map(diagnostics, (diagnostic) => {
          return diagnostic.file;
        }),
        ['a.md', 'ﬁle.md'],
      );
    });
  });
});
