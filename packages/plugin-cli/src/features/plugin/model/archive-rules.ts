import { Array, ByteSize, Option, pipe, String } from 'effect';

import type { PackageEntry, PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';

/**
 * The most entries an uploaded plugin archive may hold.
 */
const MAX_ENTRIES = 5000;

/**
 * The most bytes one archive member may hold: 100 MiB.
 */
const MAX_MEMBER_SIZE = ByteSize.mebibytes(100);

/**
 * The most bytes the extracted archive may hold: 512 MiB.
 */
const MAX_TOTAL_SIZE = ByteSize.mebibytes(512);

/**
 * The most segments an archive path may have, the file name included.
 */
const MAX_SEGMENTS = 20;

/**
 * The size of an entry, nothing for anything but a regular file.
 */
const sizeOf = (entry: PackageEntry) => {
  if (entry.type !== 'file') {
    return ByteSize.bytes(0);
  }

  return ByteSize.bytes(entry.bytes.length);
};

/**
 * A size limit as the host's messages print it.
 */
const formatLimit = (limit: ByteSize.ByteSize) => {
  return ByteSize.format(limit, {
    system: 'binary',
  });
};

/**
 * The first problem of an entry's path, if any.
 */
const pathFailure = (entry: PackageEntry): Option.Option<Diagnostic> => {
  if (String.trim(entry.path) !== entry.path) {
    return Option.some(failure('archive_member_path_has_outer_whitespace', entry.path, 'path must not begin or end with whitespace'));
  }

  if (pipe(entry.path, String.includes('\\'))) {
    return Option.some(failure('archive_member_path_has_backslash', entry.path, 'path must not hold a backslash'));
  }

  if (String.split(entry.path, '/').length > MAX_SEGMENTS) {
    return Option.some(failure('archive_member_path_too_deep', entry.path, `path must have at most ${MAX_SEGMENTS} segments`));
  }

  return Option.none();
};

/**
 * The problems of one entry: its path, its type and its size.
 */
const entryDiagnostics = (entry: PackageEntry): readonly Diagnostic[] => {
  const type = Array.of(failure('archive_member_type_unsupported', entry.path, `must be a regular file or a folder, not a ${entry.type}`));

  const size = Array.of(failure('archive_member_too_large', entry.path, `must be ${formatLimit(MAX_MEMBER_SIZE)} or less`));

  return [
    ...Option.toArray(pathFailure(entry)),
    ...Array.filter(type, () => {
      return entry.type === 'symlink' || entry.type === 'other';
    }),
    ...Array.filter(size, () => {
      return ByteSize.isGreaterThan(sizeOf(entry), MAX_MEMBER_SIZE);
    }),
  ];
};

/**
 * The key two paths share when the host would take them for one: case and Unicode compatibility folded.
 */
const normalizedPath = (path: string) => {
  return pipe(path, String.normalize('NFKC'), String.toLowerCase);
};

/**
 * The errors of paths that collide with an earlier path once case and Unicode are folded.
 */
const collisionDiagnostics = (entries: readonly PackageEntry[]): readonly Diagnostic[] => {
  const keys = Array.map(entries, (entry) => {
    return normalizedPath(entry.path);
  });

  return Array.flatMap(entries, (entry, index) => {
    return pipe(
      Array.findFirst(Array.take(entries, index), (_earlier, position) => {
        return Option.contains(Array.get(keys, position), normalizedPath(entry.path));
      }),
      Option.map((earlier) => {
        return failure('archive_member_path_normalization_collision', entry.path, `path collides with ${earlier.path} once case and Unicode are normalized`);
      }),
      Option.toArray,
    );
  });
};

/**
 * The errors of the archive as a whole: empty, too many entries or too many bytes.
 */
const totalDiagnostics = (entries: readonly PackageEntry[]): readonly Diagnostic[] => {
  if (Array.isReadonlyArrayEmpty(entries)) {
    return [failure('archive_empty', '.', 'the plugin holds no files to package')];
  }

  const total = Array.reduce(entries, ByteSize.bytes(0), (sum, entry) => {
    return ByteSize.sum(sum, sizeOf(entry));
  });

  return [
    ...Array.filter([failure('archive_too_many_entries', '.', `the plugin must hold at most ${MAX_ENTRIES} entries, not ${entries.length}`)], () => {
      return entries.length > MAX_ENTRIES;
    }),
    ...Array.filter([failure('archive_uncompressed_too_large', '.', `the plugin must hold at most ${formatLimit(MAX_TOTAL_SIZE)} of files`)], () => {
      return ByteSize.isGreaterThan(total, MAX_TOTAL_SIZE);
    }),
  ];
};

/**
 * Checks the files a plugin package would put into its archive against the host's archive limits.
 */
export const archiveDiagnostics = (snapshot: PluginSnapshot): readonly Diagnostic[] => {
  return [...totalDiagnostics(snapshot.entries), ...Array.flatMap(snapshot.entries, entryDiagnostics), ...collisionDiagnostics(snapshot.entries)];
};
