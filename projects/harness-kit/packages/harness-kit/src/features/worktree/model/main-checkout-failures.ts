import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A reading of a command line that met what the engine holds (`engineLimit`): the line nests too deeply for the call
 * stack, or holds a text too long. The Policy expects it and refuses the line. `problem` is the engine's error in
 * words, and the cause is what was thrown.
 */
export class LineTooDeep extends Schema.TaggedError<
  LineTooDeep,
  {
    readonly brand: unique symbol;
  }
>()('LineTooDeep', {
  cause: ServerOnlyCause,
  message: Schema.String,
  problem: Schema.String,
}) {}

/**
 * A reading of a command line that stopped on any other error, a defect of the parser: the Policy dies of it where
 * nothing else refuses the line, so that its fail mode answers the call, names the problem and advises no retry, rather
 * than reading it as a line that reaches nothing. `problem` names the error, and the cause is the thrown value, or,
 * where the parser caught it, what the parser says of it (`ParseStop`).
 */
export class LineReadFailed extends Schema.TaggedError<
  LineReadFailed,
  {
    readonly brand: unique symbol;
  }
>()('LineReadFailed', {
  cause: ServerOnlyCause,
  message: Schema.String,
  problem: Schema.String,
}) {}
