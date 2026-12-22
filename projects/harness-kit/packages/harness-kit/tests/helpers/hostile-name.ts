import { assert } from '@effect/vitest';

/**
 * A name whose line feed starts a line that reads as the kit's own, and whose override turns the text after it.
 */
export const HOSTILE_NAME = 'x\nPush: rm\u202Ey';

/**
 * A folder of that name.
 */
export const HOSTILE_FOLDER = `/work/${HOSTILE_NAME}`;

/**
 * Asserts that a message shows {@link HOSTILE_NAME} on its line, with a mark for each character that would act on what
 * shows it, and nowhere as it is.
 */
export const assertNameShown = (says: string) => {
  assert.include(says, 'x\uFFFDPush: rm\uFFFDy');
  assert.notInclude(says, 'x\nPush');
  assert.notInclude(says, '\u202E');
};
