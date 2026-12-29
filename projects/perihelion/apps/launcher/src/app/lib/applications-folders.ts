import type { ApplicationsFolders } from '@microeinhundert/updates/mac-app';
import { Effect, Function, Option, Path } from 'effect';

/**
 * Whether the Launcher offers to move to the Applications folder where it cannot update itself. This is the one place
 * that decides it: while it is false no screen has the button, and the words say what to do by hand.
 *
 * It stays false until the move of a copy that a browser downloaded has held on another account of this Mac, which only
 * a person can try (`docs/research/launcher-self-update.md`, "The move, tried by hand").
 */
export const OFFERS_MOVE = false;

/**
 * The folders the Launcher may move to, by the home folder of the person, none where it does not offer to move.
 */
export const applicationsFolders = Effect.fnUntraced(function* (home: string, isOffered: boolean) {
  const path = yield* Path.Path;

  const folders: ApplicationsFolders = {
    home: path.join(home, 'Applications'),
    shared: '/Applications',
  };

  return Option.liftPredicate(folders, Function.constant(isOffered));
});
