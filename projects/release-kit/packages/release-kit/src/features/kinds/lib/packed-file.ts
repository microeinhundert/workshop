import { Array, Effect, FileSystem, Function, HashMap, Match, Option, Path, Struct, Tuple } from 'effect';

import { comparableName, type PackedFile, withVersion } from '#src/features/config/model/release-files.ts';
import { buildFix, foundAt, type ReadyReleaseFile, type UnreadyReleaseFile } from '#src/features/kinds/lib/built-file.ts';
import { changedPlace, filesOf, type PackedTree, readPackedTree, treeSize, unreadable } from '#src/features/kinds/lib/packed-tree.ts';
import { type ArchiveLink, brokenLinks, type LinkFault } from '#src/features/kinds/model/archive-links.ts';
import type { BuiltContent, BuiltEntry } from '#src/features/kinds/model/built-content.ts';
import { ReleaseFileRefused } from '#src/features/kinds/model/release-file-failures.ts';
import { Archiver } from '#src/shared/api/archiver.ts';
import { ArchiveFailed } from '#src/shared/model/archive-failures.ts';

/**
 * An entry to pack: its path in the workspace as the configuration writes it, the version filled in, and the folder and
 * name it is packed by.
 */
interface WorkspaceEntry {
  readonly folder: string;
  readonly name: string;
  readonly shown: string;
}

/**
 * How a link's fault reads after "is a link to X".
 */
const faultWords = (fault: LinkFault) => {
  return Match.value(fault).pipe(
    Match.when('absolute', Function.constant('an absolute path, which holds something else or nothing on another machine')),
    Match.when('outside', Function.constant('which leads outside the archive')),
    Match.when('elsewhere', Function.constant('which leads to another file once it is unpacked, since the archive holds its entries side by side')),
    Match.when('misspelled', Function.constant('which is spelled otherwise than what it leads to, in upper and lower case or the way a letter is written, so it leads nowhere on other machines')),
    Match.exhaustive,
  );
};

/**
 * Refuses entries that would share a name where the archive is unpacked, which the version alone can bring about.
 */
const distinctEntries = Effect.fnUntraced(function* (entries: readonly WorkspaceEntry[], name: string) {
  const shared = Array.findFirst(entries, (entry, index) => {
    const twin = Array.findFirst(Array.take(entries, index), (earlier) => {
      return comparableName(earlier.name) === comparableName(entry.name);
    });

    return Option.map(twin, (earlier) => {
      return `\`${earlier.shown}\` and \`${entry.shown}\``;
    });
  });

  if (Option.isSome(shared)) {
    return yield* ReleaseFileRefused.make({
      fix: 'Rename one, or pack a folder that holds them all.',
      message: `\`${name}\` would hold ${shared.value}, which have one name once it is unpacked, so only the last would be left.`,
    });
  }
});

/**
 * Reads what an entry holds, refusing one that is missing and a folder without a file anywhere in it, which a build
 * that did nothing leaves behind; an empty folder beside files is packed.
 */
const entryTree = Effect.fnUntraced(function* (file: PackedFile, name: string, entry: WorkspaceEntry) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = path.join(entry.folder, entry.name);

  yield* fileSystem.lstat(source).pipe(foundAt(file, source, `\`${entry.shown}\`, which \`${name}\` is packed from, is not there.`));

  const tree = yield* readPackedTree(source, [entry.name]);

  if (Array.isReadonlyArrayEmpty(filesOf(tree))) {
    return yield* ReleaseFileRefused.make({
      fix: buildFix(file),
      message: `\`${entry.shown}\`, which \`${name}\` is packed from, holds no file.`,
    });
  }

  return tree;
});

/**
 * A link's path in the workspace, as the configuration writes its entry's.
 */
const shownLink = (path: Path.Path, entries: readonly WorkspaceEntry[], link: ArchiveLink) => {
  const entry = Array.findFirst(entries, ({ name }) => {
    return Option.contains(Array.head(link.at), name);
  });

  return Option.match(entry, {
    onNone: () => {
      return Array.join(link.at, '/');
    },
    onSome: ({ shown }) => {
      return path.join(shown, ...Array.drop(link.at, 1));
    },
  });
};

/**
 * Refuses links that would not lead on another machine to what they lead to here.
 */
const portableLinks = Effect.fnUntraced(function* (entries: readonly WorkspaceEntry[], tree: PackedTree) {
  const path = yield* Path.Path;

  const folders = HashMap.fromIterable(
    Array.map(entries, ({ folder, name }) => {
      return Tuple.make(name, folder);
    }),
  );

  const broken = brokenLinks({
    folders,
    links: Array.getSomes(Array.map(tree, Struct.get('link'))),
    places: Array.map(tree, Struct.get('at')),
  });

  if (Array.isReadonlyArrayEmpty(broken)) {
    return;
  }

  const lines = Array.map(broken, ({ fault, link }) => {
    return `\`${shownLink(path, entries, link)}\` is a link to \`${link.target}\`, ${faultWords(fault)}`;
  });

  return yield* ReleaseFileRefused.make({
    fix: 'Have the build put the files there themselves, or a relative link, spelled as its target is, to what is packed with it from the same folder, then run release-kit again.',
    message: `${Array.join(lines, '; ')}.`,
  });
});

/**
 * The absolute path of an archive to write, in a temporary folder that is removed with the scope, whatever it holds
 * by then.
 */
const archivePath = Effect.fnUntraced(function* (name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* Effect.mapError(
    fileSystem.makeTempDirectoryScoped({
      prefix: 'release-kit-',
    }),
    (error) => {
      return ArchiveFailed.make({
        fix: 'Free space on the disk of the temporary folder, or name another folder in `TMPDIR`, then run release-kit again.',
        message: `No temporary folder could be made to pack \`${name}\` in: ${error.message}.`,
      });
    },
  );

  return path.join(folder, name);
});

/**
 * The entries of a packed file, each by the folder and name it is packed by, the version filled in.
 */
const entriesOf = (path: Path.Path, { file, folder, version }: UnreadyReleaseFile<PackedFile>) => {
  return Array.map(file.pack, (entry): WorkspaceEntry => {
    const shown = withVersion(entry, version);
    const source = path.join(folder, shown);

    return {
      folder: path.dirname(source),
      name: path.basename(source),
      shown,
    };
  });
};

/**
 * The size of an archive once it is written.
 */
const archiveSize = Effect.fnUntraced(function* (archive: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const { size } = yield* Effect.mapError(fileSystem.stat(archive), (error) => {
    return ArchiveFailed.make({
      fix: 'Run release-kit again.',
      message: `The archive ${archive} could not be read once it was packed: ${error.message}.`,
    });
  });

  return size;
});

/**
 * What each of the entries holds, refusing those that cannot be packed as they are: two of one name, one that is
 * missing or holds no file, and links that would be broken on another machine.
 */
const packable = Effect.fnUntraced(function* (file: PackedFile, name: string, entries: readonly WorkspaceEntry[]) {
  yield* distinctEntries(entries, name);

  const trees = yield* Effect.forEach(
    entries,
    (entry) => {
      return entryTree(file, name, entry);
    },
    {
      concurrency: 1,
    },
  );

  yield* portableLinks(entries, Array.flatten(trees));

  return trees;
});

/**
 * Packs with `pack`, refusing the archive where what it is packed from changed meanwhile: `tar` fills up a file that
 * shrinks while it is read, and says nothing.
 */
const packedUnchanged = Effect.fnUntraced(function* <Requirements>({ file, name }: UnreadyReleaseFile<PackedFile>, entries: readonly WorkspaceEntry[], pack: Effect.Effect<void, ArchiveFailed, Requirements>) {
  const before = yield* packable(file, name, entries);

  yield* pack;

  const after = yield* packable(file, name, entries);
  const changed = changedPlace(Array.flatten(before), Array.flatten(after));

  if (Option.isSome(changed)) {
    return yield* ReleaseFileRefused.make({
      fix: 'See that nothing writes to the files while they are packed, a build that still runs above all, then run release-kit again.',
      message: `\`${name}\` may not hold what was built: ${changed.value} changed while it was packed.`,
    });
  }
});

/**
 * The files and links an entry holds. The folder it lies in is resolved, and nothing below it is: `tar` packs a link as
 * a link.
 */
const builtEntry = Effect.fnUntraced(function* ({ folder, shown }: WorkspaceEntry, tree: PackedTree) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const real = yield* fileSystem.realPath(folder).pipe(unreadable(folder));

  const entry: BuiltEntry = {
    places: Array.map(filesOf(tree), ({ at, written }) => {
      return {
        source: path.join(real, ...at),
        written,
      };
    }),
    shown,
  };

  return entry;
});

/**
 * What a packed file is to be packed from, refused as packing it would be.
 */
export const packedContent = Effect.fnUntraced(function* (unready: UnreadyReleaseFile<PackedFile>) {
  const path = yield* Path.Path;
  const entries = entriesOf(path, unready);
  const trees = yield* packable(unready.file, unready.name, entries);

  const content: BuiltContent = {
    entries: yield* Effect.forEach(
      Array.zip(entries, trees),
      ([entry, tree]) => {
        return builtEntry(entry, tree);
      },
      {
        concurrency: 1,
      },
    ),
    size: treeSize(Array.flatten(trees)),
  };

  return content;
});

/**
 * Files and folders packed into one archive in a temporary folder.
 */
export const packedFile = Effect.fnUntraced(function* (unready: UnreadyReleaseFile<PackedFile>) {
  const archiver = yield* Archiver;
  const path = yield* Path.Path;
  const entries = entriesOf(path, unready);

  const archive = yield* archivePath(unready.name);

  yield* packedUnchanged(unready, entries, archiver.pack(entries, archive));

  const size = yield* archiveSize(archive);

  const ready: ReadyReleaseFile = {
    file: archive,
    name: unready.name,
    size,
  };

  return ready;
});
