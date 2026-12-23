import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * The fields every configuration failure carries: what is wrong (`message`), the step that clears it (`fix`) and the
 * configuration files involved (`files`, absolute paths), which a tool may still let a person or an agent edit while
 * the configuration is broken.
 */
const BROKEN_CONFIG_FIELDS = {
  files: Schema.Array(Schema.String),
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
};

/**
 * No configuration was found: the `--config` path does not exist, or the searched folder holds neither of the tool's
 * configuration files.
 */
export class ConfigNotFound extends Schema.TaggedError<
  ConfigNotFound,
  {
    readonly brand: unique symbol;
  }
>()('ConfigNotFound', BROKEN_CONFIG_FIELDS) {}

/**
 * A configuration file could not be loaded: it cannot be read, is not JSON, or its module throws or has no default
 * export; or its loading died or did not finish within the deadline (`withLoadDeadline`). Its `cause` is what the
 * module or the loading threw.
 */
export class ConfigUnloadable extends Schema.TaggedError<
  ConfigUnloadable,
  {
    readonly brand: unique symbol;
  }
>()('ConfigUnloadable', {
  ...BROKEN_CONFIG_FIELDS,
  cause: ServerOnlyCause,
}) {}

/**
 * A configuration was loaded but is not a valid one: it does not decode, two files are found in the searched folder, an
 * id is listed twice, an entry names an unknown constructor or invalid options, or the `extend` chain loops.
 */
export class ConfigInvalid extends Schema.TaggedError<
  ConfigInvalid,
  {
    readonly brand: unique symbol;
  }
>()('ConfigInvalid', BROKEN_CONFIG_FIELDS) {}

/**
 * A configuration that extends another one loosens it: it replaces, opens or narrows what the extended configuration
 * enforces instead of only tightening it.
 */
export class ConfigLoosened extends Schema.TaggedError<
  ConfigLoosened,
  {
    readonly brand: unique symbol;
  }
>()('ConfigLoosened', BROKEN_CONFIG_FIELDS) {}

/**
 * Any reason the configuration cannot be used.
 */
export type ConfigFailure = ConfigInvalid | ConfigLoosened | ConfigNotFound | ConfigUnloadable;
