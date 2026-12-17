import { Array, ByteSize, Function, Match, Option, pipe, Record, String } from 'effect';

import type { ArchiveLimits, Platform, SymlinkPolicy } from '#src/features/plugin/model/platform.ts';
import type { PackageEntry, PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure, warning } from '#src/shared/model/diagnostic.ts';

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
 * A size limit as the messages print it.
 */
const formatLimit = (limit: ByteSize.ByteSize) => {
  return ByteSize.format(limit, {
    system: 'binary',
  });
};

/**
 * The first problem of an entry's path that every platform refuses, if any.
 */
const pathFailure = (entry: PackageEntry): Option.Option<Diagnostic> => {
  if (String.trim(entry.path) !== entry.path) {
    return Option.some(failure('package_path_has_outer_whitespace', entry.path, 'path must not begin or end with whitespace'));
  }

  if (pipe(entry.path, String.includes('\\'))) {
    return Option.some(failure('package_path_has_backslash', entry.path, 'path must not hold a backslash'));
  }

  return Option.none();
};

/**
 * The problem of a symbolic link under the platform's policy: an error where the platform refuses links, a warning
 * where it follows them, since the link's target is not checked.
 */
const symlinkDiagnostic = (policy: SymlinkPolicy, entry: PackageEntry): Diagnostic => {
  return Match.value(policy).pipe(
    Match.when('refused', () => {
      return failure('package_symlink_refused', entry.path, 'must be a regular file or a folder, not a symbolic link');
    }),
    Match.when('followed', () => {
      return warning('package_symlink_unchecked', entry.path, 'is a symbolic link, which the host follows but this check does not, so its target is not checked');
    }),
    Match.exhaustive,
  );
};

/**
 * The problem of an entry's type: a symbolic link under the platform's policy, or a special file, which no platform
 * installs.
 */
const typeDiagnostics = (platform: Platform, entry: PackageEntry): readonly Diagnostic[] => {
  return Match.value(entry.type).pipe(
    Match.when('symlink', () => {
      return [symlinkDiagnostic(platform.symlinks, entry)];
    }),
    Match.when('other', () => {
      return [failure('package_entry_type_unsupported', entry.path, 'must be a regular file, a folder or a symbolic link')];
    }),
    Match.whenOr('file', 'directory', Function.constant(Array.empty<Diagnostic>())),
    Match.exhaustive,
  );
};

/**
 * The key two paths share when a case-insensitive file system or an archive takes them for one: case and Unicode
 * compatibility folded.
 */
const normalizedPath = (path: string) => {
  return pipe(path, String.normalize('NFKC'), String.toLowerCase);
};

/**
 * The errors of paths that collide with an earlier path once case and Unicode are folded.
 */
const collisionDiagnostics = (entries: readonly PackageEntry[]): readonly Diagnostic[] => {
  const groups = Array.groupBy(entries, (entry) => {
    return normalizedPath(entry.path);
  });

  return Array.flatMap(Record.values(groups), (group) => {
    const [earlier, ...later] = group;

    return Array.map(later, (entry) => {
      return failure('package_path_collision', entry.path, `path collides with ${earlier.path} once case and Unicode are normalized`);
    });
  });
};

/**
 * The errors of one entry against the limits of the platform's archive: too deep a path or too many bytes.
 */
const memberDiagnostics = (limits: ArchiveLimits, entry: PackageEntry): readonly Diagnostic[] => {
  return [
    ...Array.filter([failure('archive_member_path_too_deep', entry.path, `path must have at most ${limits.maxSegments} segments`)], () => {
      return String.split(entry.path, '/').length > limits.maxSegments;
    }),
    ...Array.filter([failure('archive_member_too_large', entry.path, `must be ${formatLimit(limits.maxMemberSize)} or less`)], () => {
      return ByteSize.isGreaterThan(sizeOf(entry), limits.maxMemberSize);
    }),
  ];
};

/**
 * The errors of the archive as a whole: too many entries or too many bytes.
 */
const totalDiagnostics = (limits: ArchiveLimits, entries: readonly PackageEntry[]): readonly Diagnostic[] => {
  const total = Array.reduce(entries, ByteSize.bytes(0), (sum, entry) => {
    return ByteSize.sum(sum, sizeOf(entry));
  });

  return [
    ...Array.filter([failure('archive_too_many_entries', '.', `the plugin must hold at most ${limits.maxEntries} entries, not ${entries.length}`)], () => {
      return entries.length > limits.maxEntries;
    }),
    ...Array.filter([failure('archive_uncompressed_too_large', '.', `the plugin must hold at most ${formatLimit(limits.maxTotalSize)} of files`)], () => {
      return ByteSize.isGreaterThan(total, limits.maxTotalSize);
    }),
  ];
};

/**
 * The errors of the platform's archive limits, none for a platform that installs plugins as folders.
 */
const archiveDiagnostics = (platform: Platform, entries: readonly PackageEntry[]): readonly Diagnostic[] => {
  return Option.match(platform.archive, {
    onNone: Array.empty<Diagnostic>,
    onSome: (limits) => {
      return [
        ...totalDiagnostics(limits, entries),
        ...Array.flatMap(entries, (entry) => {
          return memberDiagnostics(limits, entry);
        }),
      ];
    },
  });
};

/**
 * Checks the entries a platform packages from a plugin folder, whatever the platform: that there are some, that their
 * paths and types travel to every file system, and the limits of the platform's archive where it uploads one.
 */
export const packageDiagnostics = (platform: Platform, snapshot: PluginSnapshot): readonly Diagnostic[] => {
  if (Array.isReadonlyArrayEmpty(snapshot.entries)) {
    return [failure('package_empty', '.', 'the plugin holds no files to package')];
  }

  return [
    ...Array.flatMap(snapshot.entries, (entry) => {
      return [...Option.toArray(pathFailure(entry)), ...typeDiagnostics(platform, entry)];
    }),
    ...collisionDiagnostics(snapshot.entries),
    ...archiveDiagnostics(platform, snapshot.entries),
  ];
};
