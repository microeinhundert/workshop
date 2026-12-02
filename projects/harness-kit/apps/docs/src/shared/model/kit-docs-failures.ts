import { Schema } from 'effect';

/**
 * A doc of the kit that does not start with its title, a `# ` heading, so the site cannot title its page; its message
 * names the file.
 */
export class KitDocUntitled extends Schema.TaggedError<
  KitDocUntitled,
  {
    readonly brand: unique symbol;
  }
>()('KitDocUntitled', {
  message: Schema.String,
}) {}

/**
 * A doc of the kit with a `|` inside a code span of a table row, which ends the cell on GitHub and on the site alike;
 * its message names the file and line and the escaped `\|` both show as `|`.
 */
export class KitDocTablePipe extends Schema.TaggedError<
  KitDocTablePipe,
  {
    readonly brand: unique symbol;
  }
>()('KitDocTablePipe', {
  message: Schema.String,
}) {}
