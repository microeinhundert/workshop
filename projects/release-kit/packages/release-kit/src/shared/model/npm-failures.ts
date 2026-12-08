import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * An npm command or registry read failed: the network, the registry's answer, or credentials the job lacks.
 */
export class NpmCommandFailed extends Schema.TaggedError<
  NpmCommandFailed,
  {
    readonly brand: unique symbol;
  }
>()('NpmCommandFailed', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints: what failed, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * Staging a version found it already on the registry, staged or published by another run between the probe and the
 * write; the step reads it again and compares.
 */
export class VersionAlreadyExists extends Schema.TaggedError<
  VersionAlreadyExists,
  {
    readonly brand: unique symbol;
  }
>()('VersionAlreadyExists', {
  packageName: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints, should a step ever let it through: the version.
   */
  override get [CliError.userMessage]() {
    return `${this.packageName}@${this.version} is already on the registry.`;
  }
}
