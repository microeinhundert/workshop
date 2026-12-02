import type { FileRedirection } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option } from 'effect';

/**
 * The redirection operators that read a file instead of writing one.
 */
const READING_OPERATORS = ['<', '<&'];

/**
 * A file descriptor a `>&` redirection duplicates or closes (`2>&1`, `>&-`), instead of a file it writes.
 */
const DESCRIPTOR_TARGET = /^(?:\d+|-)$/u;

/**
 * The file a redirection may write without writing anything.
 */
const NULL_DEVICE = '/dev/null';

/**
 * Whether a file redirection is a `>&` that duplicates or closes a file descriptor instead of writing a file.
 */
const duplicatesDescriptor = ({ redirection, target }: FileRedirection) => {
  return redirection.operator === '>&' && DESCRIPTOR_TARGET.test(target);
};

/**
 * Whether a file redirection writes a file, the one judgment every guard of the kit makes: any operator but a reading
 * one (`<`, `<&`) opens its target for writing, `<>` too, unless it is a `>&` onto a file descriptor (`2>&1`) or `-`
 * (`>&-`), or its target is `/dev/null`. A `>&` onto a target the line cannot tell (`>&$UNKNOWN`) writes, since it may
 * name a file.
 */
export const writesFile = (found: FileRedirection) => {
  if (Array.contains(READING_OPERATORS, found.redirection.operator) || duplicatesDescriptor(found)) {
    return false;
  }

  return !Option.contains(found.path, NULL_DEVICE);
};
