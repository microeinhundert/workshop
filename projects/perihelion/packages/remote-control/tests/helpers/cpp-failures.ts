import { Schema } from 'effect';

/**
 * A file of the stage's C++ is not in a shape the drift check reads: the file, what the check looked for in it and
 * what it found there instead.
 */
export class CppUnreadable extends Schema.TaggedError<
  CppUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('CppUnreadable', {
  file: Schema.String,
  found: Schema.String,
  message: Schema.String,
  sought: Schema.String,
}) {}

/**
 * What the check looked for in a file of the stage's C++, and what it found there instead.
 */
interface Unread {
  readonly file: string;
  readonly found: string;
  readonly sought: string;
}

/**
 * The failure of a read of the stage's C++, its message built from the file, what was sought and what was found.
 */
export const cppUnreadable = ({ file, found, sought }: Unread) => {
  return CppUnreadable.make({
    file,
    found,
    message: `${file} is not in a shape the drift check reads: it looked for ${sought} and found ${found}.`,
    sought,
  });
};
