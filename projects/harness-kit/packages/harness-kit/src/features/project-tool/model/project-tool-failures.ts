import { Schema } from 'effect';

/**
 * A tool's program is not installed: where it was looked for (`message`, no full stop at its end), and what the tool's
 * hint says to do about it, if it has one.
 */
export class ToolProgramMissing extends Schema.TaggedError<
  ToolProgramMissing,
  {
    readonly brand: unique symbol;
  }
>()('ToolProgramMissing', {
  hint: Schema.Option(Schema.String),
  message: Schema.String,
}) {}
