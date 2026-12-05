import { Context, Effect, Function, String } from 'effect';

/**
 * The platforms, as Node names them (`process.platform`), whose file systems ignore case by default: `.ENV` and `.env`
 * are one file there.
 */
const CASE_INSENSITIVE_PLATFORMS: readonly string[] = ['darwin', 'win32'];

/**
 * The platform the kit runs on, as Node names it (`process.platform`); a test provides another, to decide as the kit
 * does there.
 */
export const HostPlatform = Context.Reference<string>('@microeinhundert/harness-kit/shared/model/case-folding/HostPlatform', {
  defaultValue: () => {
    return globalThis.process.platform;
  },
});

/**
 * The lower case of a character, kept as it is when its lower case is longer (a few characters become two code units),
 * so that a folded text has the length of the text and an index into one is an index into the other.
 */
const lowerOf = (character: string) => {
  const lower = String.toLowerCase(character);

  if (lower.length === character.length) {
    return lower;
  }

  return character;
};

/**
 * A text with its upper case letters in lower case, of the same length.
 */
export const foldCase = (text: string) => {
  return text.replaceAll(/\p{Lu}/gu, lowerOf);
};

/**
 * How texts are made equal for a comparison on the platform: case folded where its file system ignores case, as they are
 * everywhere else.
 */
export const caseFold = Effect.fnUntraced(function* () {
  const hostPlatform = yield* HostPlatform;

  if (CASE_INSENSITIVE_PLATFORMS.includes(hostPlatform)) {
    return foldCase;
  }

  return Function.identity;
});
