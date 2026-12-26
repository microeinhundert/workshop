import { Schema } from 'effect';

/**
 * How a name of the Desk is written, as the reference of a field that takes one says it.
 */
export const DESK_NAME_FORM = 'A letter, then letters, digits, spaces, `-` and `_`, 32 characters at most. Two names that differ only in their capitals are one.';

/**
 * A name of the Desk: a letter, then letters, digits, spaces, `-` and `_`, 32 characters at most. Two names that differ
 * only in their capitals are one.
 */
export const DeskName = Schema.String.check(
  Schema.isPattern(/^[A-Za-z][A-Za-z0-9 _-]{0,31}$/u, {
    expected: 'a letter, then letters, digits, spaces, - and _, 32 characters at most',
  }),
);
