import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * clang-format could not format a source file: the file does not parse, or the style is invalid.
 */
export class SourceUnformattable extends Schema.TaggedError<
  SourceUnformattable,
  {
    readonly brand: unique symbol;
  }
>()('SourceUnformattable', {
  cause: ServerOnlyCause,
  file: Schema.String,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * Laying out a file would change more of its bytes than the layout: some of them are no UTF-8, which a text cannot
 * hold.
 */
export class SourceUndecodable extends Schema.TaggedError<
  SourceUndecodable,
  {
    readonly brand: unique symbol;
  }
>()('SourceUndecodable', {
  file: Schema.String,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and what to do.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * Laying out a file's HLSL would change what it says: clang-format, which reads HLSL as C++, moves, adds or takes away
 * a token of it.
 */
export class SourceTokensChanged extends Schema.TaggedError<
  SourceTokensChanged,
  {
    readonly brand: unique symbol;
  }
>()('SourceTokensChanged', {
  file: Schema.String,
  line: Schema.Int,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the place and the change.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A check found source files that clang-format would change.
 */
export class SourcesUnformatted extends Schema.TaggedError<
  SourcesUnformatted,
  {
    readonly brand: unique symbol;
  }
>()('SourcesUnformatted', {
  files: Schema.Array(Schema.String),
  message: Schema.String,
}) {
  /**
   * What a person reads when the check fails: the message, which lists the files and names the fix.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
