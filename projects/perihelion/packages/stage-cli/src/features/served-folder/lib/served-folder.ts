import { thrownText } from '@microeinhundert/effect-kit';
import { AskedFile, type ServedFile, serveStageFiles, STAGE_PORT_VARIABLE } from '@microeinhundert/perihelion-stage-files';
import { Array, Console, Context, Duration, Effect, FileSystem, Function, Option, Path, Record, Ref, Schedule, Stream } from 'effect';

import { lookInFolder, openFirst } from '#src/features/served-folder/api/folder-items.ts';
import type { FolderItem } from '#src/features/served-folder/model/folder-item.ts';
import { type FolderLook, newLines, newlyUnreadable, NOTHING_FOUND } from '#src/features/served-folder/model/folder-look.ts';
import { FolderNotServed, ServedFolderEmpty } from '#src/features/served-folder/model/served-folder-failures.ts';

/**
 * How long a file has to stay the same before it gets its ID.
 */
const LOOK_AGAIN = Schedule.spaced(Duration.seconds(1));

/**
 * Says in the log that something of the folder cannot be read.
 */
const logUnreadable = (reason: string) => {
  return Effect.logWarning('served_folder_unreadable').pipe(Effect.annotateLogs('reason', reason));
};

/**
 * Opens the file of the item a kind and an ID name, none where the
 * folder holds no such item, or none any more as it was when it got its ID.
 */
const openNamed = (items: readonly FolderItem[], kind: FolderItem['kind'], { id }: Pick<AskedFile, 'id'>) => {
  const named = Array.filter(items, (item) => {
    return item.kind === kind && item.hash === id;
  });

  return openFirst(named, logUnreadable);
};

/**
 * Opens what a Stage asks for where the folder holds it.
 */
const openAsked = (items: readonly FolderItem[]) => {
  return AskedFile.match({
    // Nobody is announced without the Launcher.
    AnnouncementSound: Function.constant(Effect.succeedNone),
    Music: (asked) => {
      return openNamed(items, 'Music', asked);
    },
    Score: (asked) => {
      return openNamed(items, 'Score', asked);
    },
    TrackSound: (asked) => {
      return openNamed(items, 'Track', asked);
    },
  });
};

/**
 * Finds what a Stage asks for in what the folder held when it was last looked at. Where it cannot be
 * read, from the start or while it is sent, the log says so, since the Stage only learns that it failed.
 */
const findIn = Effect.fnUntraced(function* (look: Ref.Ref<FolderLook>, asked: AskedFile) {
  const { items } = yield* Ref.get(look);
  const found = yield* openAsked(items)(asked);

  return Option.map(found, ({ bytes, size }): ServedFile => {
    return {
      bytes: Stream.tapError(bytes, ({ message }) => {
        return logUnreadable(message);
      }),
      size,
    };
  });
});

/**
 * Looks at the folder again, prints the IDs that are new and says
 * once in the log what cannot be read, until it can be read again.
 */
const lookAgain = Effect.fnUntraced(function* (root: string, look: Ref.Ref<FolderLook>) {
  const before = yield* Ref.get(look);
  const now = yield* lookInFolder(root, before);

  yield* Ref.set(look, now);
  yield* Effect.forEach(newlyUnreadable(now, before), logUnreadable, {
    concurrency: 1,
    discard: true,
  });
  yield* Effect.forEach(
    newLines(now, before),
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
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
 * the files it holds at first, which have no ID yet. Fails where something in it cannot be read,
 * and where it holds nothing, since it is then most likely another folder than was meant.
 */
const firstLook = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const root = yield* fileSystem.realPath(folder).pipe(
    Effect.mapError(({ message }) => {
      return notServed(folder, message);
    }),
  );

  const look = yield* lookInFolder(root, NOTHING_FOUND);

  if (Array.isReadonlyArrayNonEmpty(look.unreadable)) {
    return yield* notServed(folder, Array.join(look.unreadable, '\n'));
  }

  if (Array.isReadonlyArrayEmpty(look.unsettled)) {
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
 * Serves a folder for the scope and prints its address: gives the variables that tell the Stage of it,
 * and what looks at the folder again, before which nothing is found in it.
 */
const openFolder = Effect.fnUntraced(function* (folder: string) {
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

  return {
    again: lookAgain(root, look),
    variables: Record.singleton(STAGE_PORT_VARIABLE, `${port}`),
  };
});

/**
 * Serves the Tracks, their music and the Scores of a folder to the Stage for the scope and prints their
 * address, and the ID of each file once it is whole, of one that comes or changes later too: gives the
 * variables that tell the Stage of it. An ID is the hash of a file's content, so what changes gets
 * another ID and is no longer found by the one before.
 */
export const serveFolder = Effect.fn('serveFolder')(function* (folder: string) {
  const { again, variables } = yield* openFolder(folder);

  yield* again.pipe(Effect.schedule(LOOK_AGAIN), Effect.forkScoped);

  return variables;
});

/**
 * Serves a folder as it stands for the scope, each of its files under its ID
 * from the start: for a Stage that is started with the IDs, which asks for them
 * once and by itself, however long the sounds of the folder take to be hashed.
 */
export const serveFolderAsItStands = Effect.fn('serveFolderAsItStands')(function* (folder: string) {
  const { again, variables } = yield* openFolder(folder);

  yield* again;

  return variables;
});
