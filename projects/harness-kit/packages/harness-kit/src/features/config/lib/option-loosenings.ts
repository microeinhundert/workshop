import { type ConfigFile, invalidConfig } from '@microeinhundert/kit-foundation';
import { Effect, Function, Option, type Schema } from 'effect';

import type { PolicyEntry } from '#src/features/config/model/harness-config.ts';
import { HARNESS_KIT_TOOL } from '#src/features/config/model/harness-kit-tool.ts';
import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { optionsProblem } from '#src/features/config/model/removed-options.ts';

/**
 * The extended configuration's entry and the local entry that overrides
 * it, and the file that declares the extended one, when known.
 */
interface OptionsPair {
  readonly central: PolicyEntry;
  readonly centralFile: Option.Option<string>;
  readonly local: PolicyEntry;
}

/**
 * The configuration's failure for options of an entry that do not decode, naming the file that writes the entry.
 */
const invalidOptions = (file: ConfigFile, entry: PolicyEntry) => {
  return (error: Schema.SchemaError) => {
    return invalidConfig(HARNESS_KIT_TOOL, file, optionsProblem(entry, error));
  };
};

/**
 * The ways the options of a local entry loosen those of the extended entry it overrides, once the options of both
 * decode. Each side is decoded first, so the failure blames the file that writes the options, and a constructor that
 * compares options as written does not call an unknown one a loosening.
 */
export const optionLoosenings = Effect.fnUntraced(function* (constructor: PolicyConstructor, file: ConfigFile, pair: OptionsPair) {
  const { central, centralFile, local } = pair;
  const centralOptions = central.options ?? {};
  const localOptions = local.options ?? {};

  const extendedFile: ConfigFile = {
    files: file.files,
    path: Option.getOrElse(centralFile, Function.constant(file.path)),
  };

  yield* Effect.fromResult(constructor.requireOptions(centralOptions)).pipe(Effect.mapError(invalidOptions(extendedFile, central)));
  yield* Effect.fromResult(constructor.requireOptions(localOptions)).pipe(Effect.mapError(invalidOptions(file, local)));

  return yield* Effect.fromResult(constructor.requireLoosenings(centralOptions, localOptions)).pipe(Effect.mapError(invalidOptions(file, local)));
});
