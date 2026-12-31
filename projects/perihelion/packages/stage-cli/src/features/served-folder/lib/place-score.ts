import { Array, Effect, FileSystem, Option, type PlatformError, type Predicate, Result, Schema } from 'effect';

import { lookInFolder } from '#src/features/served-folder/api/folder-items.ts';
import type { FolderItem } from '#src/features/served-folder/model/folder-item.ts';
import { NOTHING_FOUND } from '#src/features/served-folder/model/folder-look.ts';
import type { ScorePlacement } from '#src/features/served-folder/model/score-placement.ts';
import { ScoreUnplaced } from '#src/features/served-folder/model/served-folder-failures.ts';

/**
 * What of a Score is read to find its Track; the stage reads the rest.
 */
const ScoreTrack = Schema.fromJsonString(
  Schema.Struct({
    Track: Schema.String,
  }),
);

/**
 * Reads the ID of the Track a Score is for.
 */
const decodeScoreTrack = Schema.decodeEffect(ScoreTrack);

/**
 * The failure of a Score that cannot be played, with why.
 */
const unplaced = (message: string) => {
  return ScoreUnplaced.make({
    message,
  });
};

/**
 * The first item of a folder that is the one meant, or the failure that says what the folder lacks.
 */
const requireItem = (items: readonly FolderItem[], isMeant: Predicate.Predicate<FolderItem>, message: string): Result.Result<FolderItem, ScoreUnplaced> => {
  return Result.fromOption(Array.findFirst(items, isMeant), () => {
    return unplaced(message);
  });
};

/**
 * The failure of a folder or a file of it that cannot be read, in the words of the file system.
 */
const unread = ({ message }: PlatformError.PlatformError) => {
  return unplaced(message);
};

/**
 * All that a folder holds, by what each file is named by. Fails where something of it cannot
 * be read, which might be what the Score needs, and which keeps the folder from being served.
 */
const itemsOf = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const root = yield* Effect.mapError(fileSystem.realPath(folder), unread);
  // A file gets its ID once two looks found it the same.
  const first = yield* lookInFolder(root, NOTHING_FOUND);
  const { items, unreadable } = yield* lookInFolder(root, first);

  if (Array.isReadonlyArrayNonEmpty(unreadable)) {
    return yield* unplaced(Array.join(unreadable, '\n'));
  }

  return items;
});

/**
 * The ID of the Track a Score is for, as its file says it.
 */
const trackOf = Effect.fnUntraced(function* ({ file }: FolderItem) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* Effect.mapError(fileSystem.readFileString(file), unread);

  const { Track } = yield* Effect.mapError(decodeScoreTrack(text), ({ message }) => {
    return unplaced(`${file} names no Track: ${message}`);
  });

  return Track;
});

/**
 * The music of a sound, which may lie in several Tracks of a folder, any of which may
 * have it. Fails where none has, and where two differ: either might be the one meant.
 */
const requireMusic = (folder: string, items: readonly FolderItem[], isTrack: Predicate.Predicate<FolderItem>): Result.Result<FolderItem, ScoreUnplaced> => {
  return Result.gen(function* () {
    const places = Array.filterMap(items, (item) => {
      if (!isTrack(item)) {
        return Result.failVoid;
      }

      return Result.succeed(`${item.name}/music.json`);
    });

    /**
     * Whether an item is a music of that sound.
     */
    const isMusic: Predicate.Predicate<FolderItem> = (item) => {
      return item.kind === 'Music' && Array.contains(places, item.name);
    };

    const music = yield* requireItem(items, isMusic, `${folder} holds no ${Array.join(places, ' or ')}, which says when the beats of the Score fall.`);

    const other = Array.findFirst(items, (item) => {
      return isMusic(item) && item.hash !== music.hash;
    });

    if (Option.isSome(other)) {
      return yield* Result.fail(unplaced(`${folder} holds two musics for one sound, ${music.name} and ${other.value.name}: keep the one the Score was written for.`));
    }

    return music;
  });
};

/**
 * The Score of a name in a folder with the Track it is for, which it names itself, and the music that lies beside that
 * one's sound: fails with `ScoreUnplaced` where the folder lacks one of the three, or has two musics for the one sound.
 */
export const placeScore = Effect.fn('placeScore')(function* (folder: string, name: string) {
  const items = yield* itemsOf(folder);

  /**
   * Whether an item is the Score of the name.
   */
  const isScore: Predicate.Predicate<FolderItem> = (item) => {
    return item.kind === 'Score' && item.name === `scores/${name}.json`;
  };

  const score = yield* Effect.fromResult(requireItem(items, isScore, `${folder} holds no Score ${name}: it would be the file scores/${name}.json.`));
  const id = yield* trackOf(score);

  /**
   * Whether an item is the Track the Score is for.
   */
  const isTrack: Predicate.Predicate<FolderItem> = ({ hash, kind }) => {
    return kind === 'Track' && hash === id;
  };

  const track = yield* Effect.fromResult(requireItem(items, isTrack, `${folder} holds no Track with the ID ${id}, which ${score.name} is for: a sound that has changed has another ID.`));
  const music = yield* Effect.fromResult(requireMusic(folder, items, isTrack));

  const placement: ScorePlacement = {
    music: music.hash,
    score: score.hash,
    track: track.hash,
  };

  return placement;
});
