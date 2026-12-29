import { Array, Console, Effect, Function, Option, Result, Struct } from 'effect';
import { type Command, Flag } from 'effect/cli';

import { LIST_FLAGS, placeFlags } from '#src/app/cli/list-flags.ts';
import type { PackedArchive } from '#src/features/version-list/lib/archive-describer.ts';
import { checkFolder, listEditor, type ListFiles, orRefusedList } from '#src/features/version-list/lib/list-editor.ts';
import { versionDescriber } from '#src/features/version-list/lib/version-describer.ts';
import { requireFreePlace, type VersionPlace } from '#src/features/version-list/model/list-changes.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import type { VersionList } from '#src/features/version-list/model/version-list.ts';
import { SourceAddress } from '#src/features/version-list/model/version-source.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * The flags of a product's signing command, for a product called by a word such as `Viewer`, with a flag for each field
 * the product's Version has of its own, under the field's name. What is published and what the command is told of its
 * files lie apart, so no field of a product can take the place of a file.
 */
export const signingFlags = <const Own extends Command.Command.Config>(word: string, own: Own) => {
  return {
    files: {
      ...LIST_FLAGS,
      archive: Flag.File('archive', {
        mustExist: true,
      }).pipe(Flag.withDescription(`The .tar.gz of the packaged ${word}, to be published as it is`)),
      archiveAddress: Flag.String('archive-address').pipe(
        Flag.withSchema(SourceAddress),
        Flag.withDescription('The full address the archive is published at, which is not asked for anything here (default: beside the list, under the name of its file)'),
        Flag.optional,
      ),
      isNewList: Flag.Boolean('new-list').pipe(Flag.withDefault(false), Flag.withDescription('Begin the first list, in a file that does not exist yet. An app refuses it where it has read a list of the product before')),
    },
    named: Struct.assign(own, placeFlags(word)),
  };
};

/**
 * The files a signing reads and writes, and the address the archive is published at.
 */
interface SigningFiles extends ListFiles {
  readonly archive: string;
  readonly archiveAddress: Option.Option<URL>;
  readonly isNewList: boolean;
}

/**
 * What a signing command is told, by {@link signingFlags}.
 */
interface SigningInput<Named extends VersionPlace> {
  readonly files: SigningFiles;
  /**
   * What it publishes of the Version, beside what it reads off the archive.
   */
  readonly named: Named;
}

/**
 * The Versions a signing adds to: those of the list there is, and none for a new one. A file that is missing begins no
 * list by itself, since a mistyped name would leave out every Version that is published, and start the numbers again.
 */
const requireBegun = <Listed extends Version>(current: Option.Option<VersionList<Listed>>, isNewList: boolean): Result.Result<readonly Listed[], string> => {
  return Option.match(current, {
    onNone: () => {
      return Result.liftPredicate([], Function.constant(isNewList), Function.constant('does not exist. Name the list that is published, or begin the first one with --new-list'));
    },
    onSome: ({ versions }) => {
      return Result.liftPredicate(versions, Function.constant(!isNewList), Function.constant('exists already. Leave --new-list out to add to it'));
    },
  });
};

/**
 * Makes the handler that adds one packaged Version to the signed list of a file
 * and keeps every other one, for a product whose Versions are described so.
 */
export const signingWith = <Listed extends Version, Named extends VersionPlace, Failure, Requirements>(product: Product<Listed>, describeVersion: (named: Named, archive: PackedArchive) => Effect.Effect<Listed, Failure, Requirements>) => {
  const openList = listEditor(product);

  return Effect.fn('signVersion')(function* ({ files, named }: SigningInput<Named>) {
    const { current, save } = yield* openList(files);
    const versions = yield* orRefusedList(files.list, requireBegun(current, files.isNewList));

    yield* orRefusedList(files.list, requireFreePlace(versions, named));
    yield* checkFolder(files.list);

    const version = yield* describeVersion(named, {
      address: files.archiveAddress,
      file: files.archive,
    });

    const saved = yield* save(Array.append(versions, version));

    yield* Console.log(saved);
  });
};

/**
 * Makes the handler of a product's signing command, which adds one
 * packaged Version to the signed list of a file and keeps every other one.
 */
export const signingHandler = <Listed extends Version>(product: Product<Listed>) => {
  return signingWith(product, versionDescriber(product));
};
