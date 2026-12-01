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
