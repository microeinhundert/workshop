import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A CSV profile could not be read for the times asked: no file that can be read, one the
 * engine never closed, or one recorded without the GPU's times or the mark they begin at.
 */
export class ProfileUnreadable extends Schema.TaggedError<
  ProfileUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('ProfileUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file, why and what to do.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A CSV profile holds the GPU's passes for fewer frames than its reader asked for.
 */
export class ProfileTooShort extends Schema.TaggedError<
  ProfileTooShort,
  {
    readonly brand: unique symbol;
  }
>()('ProfileTooShort', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and both counts.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A bench's profile does not hold every round of every variant it was to compare.
 */
export class BenchIncomplete extends Schema.TaggedError<
  BenchIncomplete,
  {
    readonly brand: unique symbol;
  }
>()('BenchIncomplete', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the profile and each variant short of rounds.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A bench's run did not set a console variable of its variants, so its times say nothing of that variable.
 */
export class BenchSettingUnset extends Schema.TaggedError<
  BenchSettingUnset,
  {
    readonly brand: unique symbol;
  }
>()('BenchSettingUnset', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names each variable that took no value.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
