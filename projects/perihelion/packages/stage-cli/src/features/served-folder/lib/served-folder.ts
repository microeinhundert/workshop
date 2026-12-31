import { thrownText } from '@microeinhundert/effect-kit';
import { AskedFile, type ServedFile, serveStageFiles, STAGE_PORT_VARIABLE } from '@microeinhundert/perihelion-stage-files';
import { Array, Console, Context, Duration, Effect, FileSystem, Function, Option, Path, pipe, type PlatformError, Record, Ref, Schedule, Stream } from 'effect';

import { folderItems, openItem, openMusic } from '#src/features/served-folder/api/folder-items.ts';
import { type FolderItem, newItems } from '#src/features/served-folder/model/folder-item.ts';
import { FolderNotServed, ServedFolderEmpty } from '#src/features/served-folder/model/served-folder-failures.ts';

/**
 * How long a file that changed may go without its new ID.
 */
const LOOK_AGAIN = Schedule.spaced(Duration.seconds(1));

/**
 * What a folder held when it was last looked at, and whether it could be read then.
 */
interface FolderLook {
  readonly isReadable: boolean;
  readonly items: readonly FolderItem[];
}

/**
 * Opens a file of the item a kind and an ID name, none where the folder holds no such item.
 */
const openOf = <Opened, Failure, Requirements>(items: readonly FolderItem[], kind: FolderItem['kind'], open: (item: FolderItem) => Effect.Effect<Option.Option<Opened>, Failure, Requirements>) => {
  return ({ id }: Pick<AskedFile, 'id'>) => {
    const asked = Array.findFirst(items, (item) => {
      return item.kind === kind && item.hash === id;
    });

    return pipe(asked, Option.map(open), Effect.transposeOption, Effect.map(Option.flatten));
  };
};

/**
 * Opens what a Stage asks for where the folder holds it, and holds it still as it was when it got its ID.
 */
const openAsked = (items: readonly FolderItem[]) => {
  return AskedFile.match({
    // Nobody is announced without the Launcher.
    AnnouncementSound: Function.constant(Effect.succeedNone),
    Score: openOf(items, 'Score', openItem),
    TrackMusic: openOf(items, 'Track', openMusic),
    TrackSound: openOf(items, 'Track', openItem),
  });
};

/**
 * Prints the ID of each item, which is what a Stage is told to load it by.
 */
const printItems = (items: readonly FolderItem[]) => {
  return Effect.forEach(
    items,
    ({ hash, kind, name }) => {
      return Console.log(`${kind} ${hash} ${name}`);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Says in the log that something of the folder cannot be read.
 */
const logUnreadable = ({ message }: PlatformError.PlatformError) => {
  return Effect.logWarning('served_folder_unreadable').pipe(Effect.annotateLogs('reason', message));
};

/**
 * Finds what a Stage asks for in what the folder held when it was last looked at. Where it cannot be
 * read, from the start or while it is sent, the log says so, since the Stage only learns that it failed.
 */
const findIn = Effect.fnUntraced(
  function* (look: Ref.Ref<FolderLook>, asked: AskedFile) {
    const { items } = yield* Ref.get(look);
    const opened = yield* openAsked(items)(asked);

    return Option.map(opened, ({ bytes, size }): ServedFile => {
      return {
        bytes: Stream.tapError(bytes, logUnreadable),
        size,
      };
    });
  },
  Effect.catchTag('PlatformError', (error) => {
    return Effect.as(logUnreadable(error), Option.none<ServedFile>());
  }),
);

/**
 * Looks at the folder again and prints the IDs that are new. Where it cannot be read, what
 * it held stays, and the log says so once, until it can be read again.
 */
const lookAgain = Effect.fnUntraced(function* (folder: string, look: Ref.Ref<FolderLook>) {
  const { isReadable, items } = yield* Ref.get(look);

  yield* folderItems(folder, items).pipe(
    Effect.matchEffect({
      onFailure: (error) => {
        return Effect.andThen(
          Ref.set(look, {
            isReadable: false,
            items,
          }),
          isReadable ? logUnreadable(error) : Effect.void,
        );
      },
      onSuccess: (now) => {
        return Effect.andThen(
          Ref.set(look, {
            isReadable: true,
            items: now,
          }),
          printItems(newItems(now, items)),
        );
      },
    }),
  );
});

/**
 * The real path of a folder, by which a link that is put into it later is told, and what it holds at first.
 * Fails where that is nothing, since the folder is then most likely another than was meant.
 */
const firstLook = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const { items, root } = yield* fileSystem.realPath(folder).pipe(
    Effect.bindTo('root'),
    Effect.bind('items', ({ root: real }) => {
      return folderItems(real, []);
    }),
    Effect.mapError(({ message }) => {
      return FolderNotServed.make({
        message: `${folder} cannot be served: ${message}`,
      });
    }),
  );

  if (Array.isReadonlyArrayEmpty(items)) {
    return yield* ServedFolderEmpty.make({
      message: `${folder} holds no Track and no Score. A Track is a folder tracks/<name>/ with its sound.wav, and beside it its music.json; a Score is a file scores/<name>.json.`,
    });
  }

  return {
    items,
    root,
  };
});

/**
 * Serves the Tracks and the Scores of a folder to the Stage for the scope and prints their IDs, and that of each file
 * that comes or changes meanwhile: gives the variables that tell the Stage of it. An ID is the hash of a file's
 * content, for a Track that of its sound, so what changes gets another ID and is no longer found by the one before.
 */
export const serveFolder = Effect.fn('serveFolder')(function* (folder: string) {
  const services = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));
  const { items, root } = yield* firstLook(folder);

  const look = yield* Ref.make<FolderLook>({
    isReadable: true,
    items,
  });

  const port = yield* serveStageFiles((asked) => {
    return findIn(look, asked).pipe(Effect.provideContext(services));
  }).pipe(
    Effect.catchTag('ServeError', ({ cause }) => {
      return FolderNotServed.make({
        message: `${folder} cannot be served, since no port of this machine could be opened: ${thrownText(cause)}`,
      });
    }),
  );

  yield* printItems(items);
  yield* lookAgain(root, look).pipe(Effect.schedule(LOOK_AGAIN), Effect.forkScoped);

  return Record.singleton(STAGE_PORT_VARIABLE, `${port}`);
});
