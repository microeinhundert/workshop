import { type ConfigFailure, withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

import type { PackageManagerFailure } from '#src/features/package-manager/model/package-manager-failures.ts';

/**
 * A settings file's hook entries do not match what the harness configuration runs: an event with an active Policy has
 * no entry, an entry runs for an event without one, or an entry differs from the one `harness-kit settings sync`
 * writes. The command line prints its message to standard error.
 */
export class SettingsDrifted extends Schema.TaggedError<
  SettingsDrifted,
  {
    readonly brand: unique symbol;
  }
>()('SettingsDrifted', {
  file: Schema.String,
  message: Schema.String,
}) {
  /**
   * What the command line prints for the drift: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A settings file cannot be read or written as hook settings: it cannot be read, is not JSON, or its `hooks` are not
 * Claude Code's hook entries.
 */
export class SettingsUnreadable extends Schema.TaggedError<
  SettingsUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('SettingsUnreadable', {
  file: Schema.String,
  message: Schema.String,
}) {
  /**
   * What the command line prints for the unreadable file: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A settings file's text changed between the moment `harness-kit settings sync` read it and the moment it would write
 * it, because Claude Code or a person wrote it meanwhile, so the sync wrote nothing over it. Nothing in the file is
 * wrong: running the sync again reads the new text. The command line prints its message to standard error.
 */
export class SettingsChangedMeanwhile extends Schema.TaggedError<
  SettingsChangedMeanwhile,
  {
    readonly brand: unique symbol;
  }
>()('SettingsChangedMeanwhile', {
  file: Schema.String,
  message: Schema.String,
}) {
  /**
   * What the command line prints for the changed file: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The harness configuration the settings are synced with cannot be used, so the hook entries it needs are unknown.
 */
export class SettingsConfigBroken extends Schema.TaggedError<
  SettingsConfigBroken,
  {
    readonly brand: unique symbol;
  }
>()('SettingsConfigBroken', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the broken configuration: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The failure for a configuration the settings cannot be synced with, or a project whose package manager the kit cannot
 * name.
 */
export const configBroken = (failure: ConfigFailure | PackageManagerFailure) => {
  return SettingsConfigBroken.make({
    message: withFixLine(failure),
  });
};

/**
 * The command line names two settings files at once: a project's folder with `--root` and a plugin's with `--plugin`.
 */
export class SettingsScopeConflict extends Schema.TaggedError<
  SettingsScopeConflict,
  {
    readonly brand: unique symbol;
  }
>()('SettingsScopeConflict', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the two folders: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
