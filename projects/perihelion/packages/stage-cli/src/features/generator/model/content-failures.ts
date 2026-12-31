import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A second run of the Generator saved files of `Content/` otherwise than the first, or none at all, against the
 * promise that the same source saves the same assets: the files that differ.
 */
export class ContentNotReproducible extends Schema.TaggedError<
  ContentNotReproducible,
  {
    readonly brand: unique symbol;
  }
>()('ContentNotReproducible', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the files that differ.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The files a run of the Generator saved could not be read to compare two runs: its list of
 * them missing or unreadable (as where the run wrote none), a file it names the system refuses
 * to read or that went away, or an earlier run's list that could not be removed before the run.
 */
export class ContentUnreadable extends Schema.TaggedError<
  ContentUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('ContentUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and the cause.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The first run of the Generator's `Content/` could not be copied aside for `--twice` to keep: a file in the way of the
 * folder it goes to, or a folder the system refuses to write.
 */
export class ContentNotKept extends Schema.TaggedError<
  ContentNotKept,
  {
    readonly brand: unique symbol;
  }
>()('ContentNotKept', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and the cause.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A step named for the Generator to run is none it registers: the name, and the steps there are.
 */
export class GeneratorStepUnknown extends Schema.TaggedError<
  GeneratorStepUnknown,
  {
    readonly brand: unique symbol;
  }
>()('GeneratorStepUnknown', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the steps there are.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The Generator's sources could not be read for the steps they register: the
 * editor module's folder is missing, or a source the system refuses to read.
 */
export class GeneratorSourceUnreadable extends Schema.TaggedError<
  GeneratorSourceUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('GeneratorSourceUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and the cause.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The first run of the Generator, or both runs, left no file in `Content/` to compare with a second run's: two runs
 * that save nothing would pass as saving the same, though such a Generator is broken.
 */
export class ContentNotSaved extends Schema.TaggedError<
  ContentNotSaved,
  {
    readonly brand: unique symbol;
  }
>()('ContentNotSaved', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder by its path
   * where the first run saved nothing (`requireSavedContent`), and as `Content/` where neither
   * did, since `requireSameContent` compares the two runs' digests and is not given the folder.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A run of the Generator ended with an error of its own that is
 * none of a material's: what stopped it, with the step where one failed.
 */
export class GeneratorFailed extends Schema.TaggedError<
  GeneratorFailed,
  {
    readonly brand: unique symbol;
  }
>()('GeneratorFailed', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which is the error in the Generator's own words.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A run of the Generator ended because materials do not compile, the confetti's vertex factory among what they are
 * compiled with: the materials, and the errors of the shader compiler, each with its file, line and column.
 */
export class MaterialsBroken extends Schema.TaggedError<
  MaterialsBroken,
  {
    readonly brand: unique symbol;
  }
>()('MaterialsBroken', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which holds the compiler's own words.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
