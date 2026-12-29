import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A programmer command names nothing to program, or names it twice: no Fixture (`--id`, or `--group`
 * with or without `--index`), no truss (`--rail` or `--flown`), no laser projector (`--index`, or
 * `--bank` and `--gap`), a strobe by its `--index` beside a `--row` or a `--column`, a stretch of a
 * pixel line (`--from` and `--to`) that holds no tube's middle, or no picture for the screens
 * (`--preset` or `--layer`), which the stage would pass over, settle in silence or refuse.
 */
export class ProgrammerTargetUnnamed extends Schema.TaggedError<
  ProgrammerTargetUnnamed,
  {
    readonly brand: unique symbol;
  }
>()('ProgrammerTargetUnnamed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flags to give.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * `set-lasers` names a gap column in a bank that holds none: the gap columns' projectors are in the bank `gaps` alone.
 */
export class GapColumnMisplaced extends Schema.TaggedError<
  GapColumnMisplaced,
  {
    readonly brand: unique symbol;
  }
>()('GapColumnMisplaced', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flags to give.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * `set-trusses` gives a Rail a travel, which the stage refuses: a Rail stands on
 * the deck and travels nowhere, only a Flown batten comes down toward the audience.
 */
export class RailTravelRefused extends Schema.TaggedError<
  RailTravelRefused,
  {
    readonly brand: unique symbol;
  }
>()('RailTravelRefused', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the truss that travels.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A request to the running stage over Remote Control failed: nothing listened, it refused the request, its answer was
 * unreadable or the command was one the stage cannot take, as the client's message says.
 */
export class RemoteRequestFailed extends Schema.TaggedError<
  RemoteRequestFailed,
  {
    readonly brand: unique symbol;
  }
>()('RemoteRequestFailed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the client's message, which names the address or the refusal.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
