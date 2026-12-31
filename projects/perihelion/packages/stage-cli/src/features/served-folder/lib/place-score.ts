import { Array, Effect, FileSystem, type PlatformError, type Predicate, Schema } from 'effect';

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
const requireItem = (items: readonly FolderItem[], isMeant: Predicate.Predicate<FolderItem>, message: string) => {
  return Effect.fromOption(Array.findFirst(items, isMeant), () => {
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
 * The Score of a name in a folder with the Track it is for, which it names itself, and the music that lies
 * beside that one's sound: fails with `ScoreUnplaced` where the folder lacks one of the three.
 */
export const placeScore = Effect.fn('placeScore')(function* (folder: string, name: string) {
  const items = yield* itemsOf(folder);

  /**
   * Whether an item is the Score of the name.
   */
  const isScore: Predicate.Predicate<FolderItem> = (item) => {
    return item.kind === 'Score' && item.name === `scores/${name}.json`;
  };

  const score = yield* requireItem(items, isScore, `${folder} holds no Score ${name}: it would be the file scores/${name}.json.`);
  const id = yield* trackOf(score);

  /**
   * Whether an item is the Track the Score is for.
   */
  const isTrack: Predicate.Predicate<FolderItem> = ({ hash, kind }) => {
    return kind === 'Track' && hash === id;
  };

  const track = yield* requireItem(items, isTrack, `${folder} holds no Track with the ID ${id}, which ${score.name} is for: a sound that has changed has another ID.`);

  /**
   * Whether an item is the music of that Track.
   */
  const isMusic: Predicate.Predicate<FolderItem> = (item) => {
    return item.kind === 'Music' && item.name === `${track.name}/music.json`;
  };

  const music = yield* requireItem(items, isMusic, `${folder} holds no ${track.name}/music.json, which says when the beats of the Score fall.`);

  const placement: ScorePlacement = {
    music: music.hash,
    score: score.hash,
    track: track.hash,
  };

  return placement;
});
