import { pipe, String } from 'effect';

/**
 * The longest name a state folder or file takes.
 */
const MAX_LENGTH = 64;

/**
 * Every character a state name may not hold: anything but ASCII letters, digits, `_` and `-`.
 */
const UNSAFE_CHARACTERS = /[^\w-]/gu;

/**
 * The name of the shared state of calls whose session id has no safe character.
 */
const SHARED = 'shared';

/**
 * A name safe to use as one folder or file of the session state, from any text such as a session id or a Policy id:
 * the text without every character but `[A-Za-z0-9_-]`, cut at 64 characters, and `shared` when nothing is left. It
 * can never name a path, so a session id such as `../../etc` stays inside the state folder.
 */
export const stateName = (text: string) => {
  const name = pipe(text, String.replaceAll(UNSAFE_CHARACTERS, ''), String.slice(0, MAX_LENGTH));

  if (String.isEmpty(name)) {
    return SHARED;
  }

  return name;
};
