import { thrownText } from '@microeinhundert/effect-kit';
import { AskedFile, type ServedFile, serveStageFiles, STAGE_PORT_VARIABLE } from '@microeinhundert/perihelion-stage-files';
import { Array, Console, Context, Duration, Effect, FileSystem, Function, Option, Path, pipe, Record, Ref, Schedule, Stream } from 'effect';

import { lookInFolder, openItem, openMusic } from '#src/features/served-folder/api/folder-items.ts';
import type { FolderItem } from '#src/features/served-folder/model/folder-item.ts';
import { type FolderLook, newItems, newlyUnreadable, servedInstead } from '#src/features/served-folder/model/folder-look.ts';
import { FolderNotServed, ServedFolderEmpty } from '#src/features/served-folder/model/served-folder-failures.ts';

/**
 * How long a file has to stay the same before it gets its ID.
 */
const LOOK_AGAIN = Schedule.spaced(Duration.seconds(1));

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
 * The line that tells the ID of an item, by which a Stage is told to load it.
 */
const itemLine = (look: FolderLook, item: FolderItem) => {
  const line = `${item.kind} ${item.hash} ${item.name}`;

  return Option.match(servedInstead(look, item), {
    onNone: Function.constant(line),
    onSome: ({ name }) => {
      return `${line} (not served: its sound is the same as that of ${name}, which is served with its own music.json)`;
    },
  });
};

/**
 * Prints a line for each of the items of a look.
 */
const printItems = (look: FolderLook, items: readonly FolderItem[]) => {
  return Effect.forEach(
    items,
    (item) => {
      return Console.log(itemLine(look, item));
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
const logUnreadable = (reason: string) => {
  return Effect.logWarning('served_folder_unreadable').pipe(Effect.annotateLogs('reason', reason));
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
        bytes: Stream.tapError(bytes, ({ message }) => {
          return logUnreadable(message);
        }),
        size,
      };
    });
  },
  Effect.catchTag('PlatformError', ({ message }) => {
    return Effect.as(logUnreadable(message), Option.none<ServedFile>());
  }),
);

/**
 * Looks at the folder again, prints the IDs that are new and says
 * once in the log what cannot be read, until it can be read again.
 */
const lookAgain = Effect.fnUntraced(function* (root: string, look: Ref.Ref<FolderLook>) {
  const before = yield* Ref.get(look);
  const now = yield* lookInFolder(root, Option.some(before));

  yield* Ref.set(look, now);
  yield* Effect.forEach(newlyUnreadable(now, before), logUnreadable, {
    concurrency: 1,
    discard: true,
  });
  yield* printItems(now, newItems(now, before));
});

/**
 * The failure of a folder that cannot be served.
 */
const notServed = (folder: string, reason: string) => {
  return FolderNotServed.make({
    message: `${folder} cannot be served: ${reason}`,
  });
};

/**
 * The real path of a folder, by which a link that is put into it later is told, and
 * what it holds at first. Fails where something in it cannot be read, and where it
 * holds nothing, since it is then most likely another folder than was meant.
 */
const firstLook = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const root = yield* fileSystem.realPath(folder).pipe(
    Effect.mapError(({ message }) => {
      return notServed(folder, message);
    }),
  );

  const look = yield* lookInFolder(root, Option.none());

  if (Array.isReadonlyArrayNonEmpty(look.unreadable)) {
    return yield* notServed(folder, Array.join(look.unreadable, '\n'));
  }

  if (Array.isReadonlyArrayEmpty(look.items)) {
    return yield* ServedFolderEmpty.make({
      message: `${folder} holds no Track and no Score. A Track is a folder tracks/<name>/ with its sound.wav, and beside it its music.json; a Score is a file scores/<name>.json.`,
    });
  }

  return {
    look,
    root,
  };
});

/**
 * Serves the Tracks and the Scores of a folder to the Stage for the scope and prints their
 * address, their IDs and the ID of each file that comes or changes meanwhile: gives the
 * variables that tell the Stage of it. An ID is the hash of a file's content, for a Track that
 * of its sound, so what changes gets another ID and is no longer found by the one before.
 */
export const serveFolder = Effect.fn('serveFolder')(function* (folder: string) {
  const services = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));
  const { look: first, root } = yield* firstLook(folder);
  const look = yield* Ref.make(first);

  const port = yield* serveStageFiles((asked) => {
    return findIn(look, asked).pipe(Effect.provideContext(services));
  }).pipe(
    Effect.catchTag('ServeError', ({ cause }) => {
      return notServed(folder, `no port of this machine could be opened: ${thrownText(cause)}`);
    }),
  );

  yield* Console.log(`Serving ${folder} at http://127.0.0.1:${port}`);
  yield* printItems(first, first.items);
  yield* lookAgain(root, look).pipe(Effect.schedule(LOOK_AGAIN), Effect.forkScoped);

  return Record.singleton(STAGE_PORT_VARIABLE, `${port}`);
});
