import { Schema, String } from 'effect';
import { CliError } from 'effect/cli';

/**
 * clang-tidy cannot analyse the C++: Homebrew's LLVM, which carries it, is not installed, or its version is not the
 * LLVM the workspace pins.
 */
export class ClangTidyUnusable extends Schema.TaggedError<
  ClangTidyUnusable,
  {
    readonly brand: unique symbol;
  }
>()('ClangTidyUnusable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the fix.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The compile database the build tool wrote cannot be read, or holds no translation unit of the project's own C++.
 */
export class CompileDatabaseUnreadable extends Schema.TaggedError<
  CompileDatabaseUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('CompileDatabaseUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A file that tells what a translation unit includes, its dependency file or a file it includes, is there and cannot
 * be read, so whether a change reaches the unit cannot be told.
 */
export class IncludesUnreadable extends Schema.TaggedError<
  IncludesUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('IncludesUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A lint is asked to apply fixes with a flag of a lint that runs unasked and only checks.
 */
export class LintFlagsRefused extends Schema.TaggedError<
  LintFlagsRefused,
  {
    readonly brand: unique symbol;
  }
>()('LintFlagsRefused', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flags and what to write instead.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A lint is about to check more translation units than it may, and has checked none.
 */
export class LintLimitExceeded extends Schema.TaggedError<
  LintLimitExceeded,
  {
    readonly brand: unique symbol;
  }
>()('LintLimitExceeded', {
  limit: Schema.Int,
  message: Schema.String,
  units: Schema.Int,
}) {
  /**
   * What a person reads when the command stops: the message, which counts the units, says why those and gives the
   * command that checks them all.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A message, and below it the last lines clang-tidy printed, where it printed any.
 */
const withPrinted = (message: string, output: string) => {
  if (String.isEmpty(output)) {
    return message;
  }

  return String.concat(message, String.concat(' The last lines clang-tidy printed:\n', output));
};

/**
 * A Homebrew root cannot be searched for clang-tidy: a folder on the way to a place it may be installed in cannot be
 * read, as the platform's reason says.
 */
export class ClangTidyUnsearchable extends Schema.TaggedError<
  ClangTidyUnsearchable,
  {
    readonly brand: unique symbol;
  }
>()('ClangTidyUnsearchable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the place and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * clang-tidy is installed but does not answer for its version: it cannot be started, it was lost, a signal or its
 * deadline ended `--version`, or `--version` exited with another code than 0 without naming its LLVM. It keeps the
 * last lines clang-tidy printed where a signal or the exit code ended it, none otherwise.
 */
export class ClangTidyNotRunnable extends Schema.TaggedError<
  ClangTidyNotRunnable,
  {
    readonly brand: unique symbol;
  }
>()('ClangTidyNotRunnable', {
  message: Schema.String,
  output: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the binary and why it does not run, and the
   * last lines clang-tidy printed below it.
   */
  override get [CliError.userMessage]() {
    return withPrinted(this.message, this.output);
  }
}

/**
 * clang-tidy ended without a verdict on a source file: it could not be started, it was lost, a signal ended it, it
 * exited with another code than 0 and had no compile error among its findings, or it refused to apply fixes. It
 * keeps the last lines clang-tidy printed, none where it printed nothing.
 */
export class ClangTidyFailed extends Schema.TaggedError<
  ClangTidyFailed,
  {
    readonly brand: unique symbol;
  }
>()('ClangTidyFailed', {
  file: Schema.String,
  message: Schema.String,
  output: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and why, and the last lines
   * clang-tidy printed below it.
   */
  override get [CliError.userMessage]() {
    return withPrinted(this.message, this.output);
  }
}

/**
 * clang-tidy had not finished a source file when its deadline passed, and was stopped.
 */
export class ClangTidyTimedOut extends Schema.TaggedError<
  ClangTidyTimedOut,
  {
    readonly brand: unique symbol;
  }
>()('ClangTidyTimedOut', {
  file: Schema.String,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and the deadline.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The lint found something in the project's C++: each finding is printed above, as `file:line:column check message`.
 */
export class LintFindingsReported extends Schema.TaggedError<
  LintFindingsReported,
  {
    readonly brand: unique symbol;
  }
>()('LintFindingsReported', {
  count: Schema.Int,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which counts the findings and names the next step.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The analysis's own compile database cannot be written: its folder cannot be made, or the file cannot be written.
 */
export class AnalysisDatabaseUnwritable extends Schema.TaggedError<
  AnalysisDatabaseUnwritable,
  {
    readonly brand: unique symbol;
  }
>()('AnalysisDatabaseUnwritable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and why.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * clang-tidy did not finish some of the project's translation units, or refused to apply their fixes: every finding it
 * made in the units it finished, a refused unit's included, is printed above, and the message names each unit, relative
 * to the project, and why.
 */
export class LintUnitsFailed extends Schema.TaggedError<
  LintUnitsFailed,
  {
    readonly brand: unique symbol;
  }
>()('LintUnitsFailed', {
  files: Schema.Array(Schema.String),
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names each unit and quotes clang-tidy.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
